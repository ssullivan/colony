"""Read-only hooks for a single motor-producing inference, never PPO replay."""
import mmap
import struct
import torch
import torch.nn.functional as F

HEADER = struct.Struct("<4s4I")
SIZE = HEADER.size + 4 * 128 * 4 + 3 * 64 * 64


class Inspector:
    def __init__(self, model, buffer=None):
        self.mem = (mmap.mmap(-1, SIZE, tagname=r"Local\ColonyBrain1")
                    if buffer is None else buffer)
        self.layers = [model.visual[i] for i in (1, 3, 5)]
        self.layers += [model.visual, model.fusion, model.memory, model.decision]
        self.values = []
        self.capturing = False
        self.hooks = [module.register_forward_hook(self.record) for module in self.layers]

    def record(self, module, inputs, output):
        if self.capturing:
            # The GRU returns (sequence, final hidden state).
            tensor = output[1] if isinstance(output, tuple) else output
            self.values.append(tensor.detach())

    @torch.no_grad()
    def infer(self, model, eyes, sensors, state, pair):
        self.values.clear()
        self.capturing = True
        try:
            result = model(eyes, sensors, state)
        finally:
            self.capturing = False
        grids = torch.stack([x.reshape(128) for x in self.values[3:]])
        maps, ids = [], []
        for layer in self.values[:3]:
            # Pick spatial contrast, not overall magnitude. Normalize only the
            # displayed copy. A constant map has zero contrast and stays dark.
            channels = layer[0]
            index = channels.flatten(1).var(1, unbiased=False).argmax()
            feature = channels[index]
            contrast = feature - feature.min()
            maps.append(F.interpolate(contrast[None, None], size=64, mode="nearest")
                        / contrast.max().clamp_min(1e-8))
            ids.append(int(index))
        pixels = (torch.cat(maps)*255).round().byte()
        self.mem[:] = (HEADER.pack(b"BRN1", pair, *ids)
                       + grids.cpu().numpy().astype("<f4", copy=False).tobytes()
                       + pixels.cpu().numpy().tobytes())
        self.values.clear()
        return result

    def close(self):
        for hook in self.hooks:
            hook.remove()
        if isinstance(self.mem, mmap.mmap):
            self.mem.close()
