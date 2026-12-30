"""Per-fish, synchronous sphere cues for the existing odometry and pursuit loop."""
import hashlib
import json
from pathlib import Path
from time import perf_counter
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import torch

from control_budget import CONTROL_BUDGET_MS
from temporal_recognition import TemporalRecognizer

DEFAULT = Path(__file__).parent/'runs/temporal-1/best.pt'
MODES = ('current', 'shadow', 'temporal')


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


class Cue:
    def __init__(self, path, vision):
        self.model = TemporalRecognizer(path, vision)
        self.worker = ThreadPoolExecutor(max_workers=1)
        self.model.pyramid.to(memory_format=torch.channels_last)
        self.reset()

    def reset(self):
        self.model.reset()
        self.last = None

    def submit(self, eyes, frame, mode):
        return self.worker.submit(self.read, eyes, frame, mode)

    def read(self, eyes, frame, mode):
        start = perf_counter()
        gap = self.last is not None and frame != ((self.last+2) & 0xffffffff or 2)
        if gap:
            self.reset()
        self.last = frame
        pixel, score = self.model.detect(eyes if eyes.flags.writeable else eyes.copy())
        if pixel is not None and not (np.isfinite(score) and np.isfinite(pixel).all()
                                      and np.all((pixel >= 0) & (pixel < 256))):
            pixel = None
        data = dict(candidate=None if pixel is None else pixel.tolist(),
                    confidence=score if np.isfinite(score) else None, gap=gap,
                    reason='shadow' if mode == 'shadow' else
                    ('abstain' if pixel is None else 'candidate'),
                    recognition_ms=1000*(perf_counter()-start))
        return pixel if mode == 'temporal' else None, data


def configure(fish, mode, path, cue=None):
    if mode not in MODES:
        raise ValueError('Unknown tracker')
    fish.tracker = mode
    fish.cue = None
    if mode != 'current':
        if not (fish.reacquire and fish.visual_odometry and fish.vision and not fish.native):
            raise ValueError('Temporal tracking requires rectified odometry and reacquisition')
        fish.cue = cue if cue is not None else Cue(path, fish.vision)
        fish.cue.reset()


def manifest(folder, checkpoint, weights, cfg, seeds, arms, slot, directional=False):
    worker = Path(__file__).resolve().parents[1]/'Local/SchoolV2/Binaries/Win64/UnrealEditor-Colony.dll'
    from dataclasses import asdict
    files = {str(p): digest(p) for p in (checkpoint, weights, worker)}
    config = dict(files=files, vision=asdict(cfg), seeds=seeds, arms=arms,
                  slot=slot, torch=torch.__version__, threads=torch.get_num_threads(),
                  current='Swimmer::Current, 4 sin(z/300), 5 cos(x/500), 0 cm/s',
                  motor_adaptation=True, stage=4, crossing=True, challenges=not directional, directional=directional,
                  code={p.name:digest(p) for p in (Path(__file__).parent/f'{name}.py' for name in
                        ('school','eval_fovea','reacquire','odometry','tracker_control','temporal_recognition'))},
                  order='alternate forward/reverse', budget_ms=CONTROL_BUDGET_MS)
    import control_fast
    config['optimizations'] = control_fast.settings()
    if config['optimizations'] != 'reference':
        for name in ('control_fast','drive_response','gaze','object_memory','spatial','reliability','refinement','world','passage'):
            config['code'][name+'.py'] = digest(Path(__file__).parent/(name+'.py'))
        if 'map' in config['optimizations'].split(','):
            config['code']['control_kernels.dll'] = digest(worker.parents[3]/'control_kernels.dll')
    (folder/'trial.json').write_text(json.dumps(config, indent=2))
