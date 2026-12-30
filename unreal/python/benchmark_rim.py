"""Batch-one stereo detector timing on a fixed recording. No simulator time."""
from control_budget import control_timing
import argparse
import json
import time
import numpy as np
import torch
from rim_detector import load_detector,peaks,prepare
from directional_policy import VISION
from projection import rectify


def benchmark(state,recording,repeat=300):
    torch.set_num_threads(1)
    torch.backends.cudnn.allow_tf32 = False
    pairs = np.load(recording,mmap_mode='r')
    frames = [torch.from_numpy(rectify(pair,VISION).copy()) for pair in pairs[::3]]
    result = dict(version=torch.__version__,recording=str(recording),repeats=repeat)
    reference = None
    for device in ['cpu','cuda']:
        if device=='cuda' and not torch.cuda.is_available():
            break
        model = load_detector(state).to(device)
        prepared = [prepare(frame.to(device)) for frame in frames]
        with torch.inference_mode():
            output = model(torch.cat(prepared)).cpu()
            if reference is None:
                reference = output
            else:
                result['max_logit_difference'] = float((reference-output).abs().max())
                result['device'] = torch.cuda.get_device_name(0)
            for full in (False,True):
                times = []
                for step in range(repeat+40):
                    idx = step%len(frames)
                    then = time.perf_counter()
                    x = prepare(frames[idx].to(device)) if full else prepared[idx]
                    pred = model(x)
                    if full:
                        peaks(pred).cpu().numpy()
                    if device=='cuda':
                        torch.cuda.synchronize()
                    if step>=40:
                        times.append((time.perf_counter()-then)*1000)
                result[device+('_with_transfers' if full else '_resident')] = dict(
                    **control_timing(times),ms=np.percentile(times,[50,95,99]).tolist(),over80=sum(t>80 for t in times))
        if device=='cuda':
            result['peak_mib'] = torch.cuda.max_memory_allocated()/2**20
    return result


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('weights')
    p.add_argument('recording')
    args = p.parse_args()
    print(json.dumps(benchmark(torch.load(args.weights,map_location='cpu',weights_only=True),args.recording)))
