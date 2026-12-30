"""Frozen reef semantics from live stereo. Never infer free space from a label."""
import time
import numpy as np
import torch
from PIL import Image

from identity_study import Encoder, ShapeEncoder, CLASSES


def restore(state):
    with torch.random.fork_rng(devices=[]):
        model = ShapeEncoder() if "shape.weight" in state["state"] else Encoder()
        model.load_state_dict(state["state"])
    if list(state["classes"]) != CLASSES:
        raise ValueError("Unexpected reef vocabulary")
    return model.eval().requires_grad_(False)


def proposal(uv, points, focal):
    # Select a supported static patch near the forward corridor. No labels,
    # simulator positions or depth buffers are available during navigation.
    if len(points) < 3:
        return
    valid = ((points[:, 0] > .32) & (points[:, 0] < 3.2)
             & (abs(uv-127.5).max(1) < 98))
    p, pixels = points[valid], uv[valid]
    if len(p) < 3:
        return
    center = np.linalg.norm(pixels-127.5, axis=1)
    for i in np.argsort(p[:, 0]+center*.008)[:8]:
        group = (np.linalg.norm(p-p[i], axis=1) < .43)
        if group.sum() >= 3:
            position = np.median(p[group], axis=0)
            x, y = np.median(pixels[group], axis=0)
            side = int(np.clip(1.25*focal/position[0], 48, 176))
            a, b = (int(np.clip(v-side/2, 0, 256-side)) for v in (x, y))
            return a, b, side, position


class ReefObserver:
    def __init__(self, state, assist=False):
        self.model = restore(state)
        self.threshold = max(.80, state["threshold"])
        self.warped = None
        if "warped_state" in state:
            self.warped = restore(dict(state,state=state["warped_state"]))
            self.warped_threshold = max(.80,state["warped_threshold"])
        self.assist = assist
        self.reset()

    def reset(self):
        self.last = None
        self.status = {}
        self.near = None

    @torch.inference_mode()
    def update(self, eye, odom):
        self.near = None
        self.status = {}
        if odom.tick % 3:
            return
        start = time.perf_counter()
        candidate = proposal(odom.static_uv, odom.points, odom.rig.focal)
        if candidate is None:
            self.last = None
            return
        a, b, side, position = candidate
        model,threshold = self.model,self.threshold
        if getattr(odom,"retina",None) and self.warped is not None:
            from paired_roi import projected_box
            xy = np.array([a,b])+(side-1)*.5
            u,v,n = projected_box(xy,side,odom.retina)
            raw = odom.raw_eyes[0,v:v+n,u:u+n].byte().numpy()
            x = torch.from_numpy(np.array(Image.fromarray(raw).resize((64,64)))).float()
            model,threshold = self.warped,self.warped_threshold
        elif getattr(odom,"retina",None):
            from native_retina import crop
            x = crop(odom.raw_eyes[0],a,b,side,odom.retina)
        else:
            patch = Image.fromarray(eye[b:b+side, a:a+side]).resize((64, 64))
            x = torch.from_numpy(np.array(patch)).float()
        logits, _ = model(((x-x.mean())/x.std().clamp_min(5))[None, None])
        prob, idx = logits.softmax(1).max(1)
        name = CLASSES[int(idx)] if prob.item() >= threshold else "unknown"
        world = odom.x+odom.R@position
        stable = (name != "unknown" and self.last is not None and self.last[0] == name
                  and np.linalg.norm(world-self.last[1]) < .35)
        self.last = name, world
        if stable and self.assist:
            self.near = torch.as_tensor(position, dtype=torch.float32)
        self.status = dict(label=name, confidence=float(prob), box=[a, b, side],
                           stable=bool(stable), range_m=float(position[0]),
                           ms=1000*(time.perf_counter()-start))
