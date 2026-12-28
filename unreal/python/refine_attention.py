"""Fine-tune attention on pre-contact approach windows from training swims."""
import argparse
import json
from pathlib import Path
import torch
from torch.nn import functional as F
from decision import Decision, features


def contexts(rows):
    for i in range(len(rows[0]["seeds"])):
        for j in range(1,len(rows)):
            prior,r = rows[j-1:j+1]
            seed = r["seeds"][i]
            if prior["seeds"][i]!=seed or prior["events"][i][1] or r["escape"][i]:
                continue
            track = r["object_memory"][i]
            stats = prior["passage"][i]
            gap = stats["clearance"]
            # A strong live track and a narrow swept path are observable.
            # Future contacts are labels only, never input to the controller.
            conflict = track[4]>=.65 and track[5]==0 and gap is not None and gap<.32
            danger = False
            for q in rows[j:j+16]:
                if q["seeds"][i]!=seed:
                    break
                if q["events"][i][1]:
                    danger = True
                    break
            yield features(track,r["eye_pose"][i],stats,prior["speed"][i]),conflict and danger


def refine(brain,rows,steps=80):
    samples,labels = zip(*contexts(rows))
    x,risk = torch.stack(samples),torch.tensor(labels)
    if not risk.any() or risk.all():
        raise ValueError("Need pre-contact conflicts and ordinary frames")
    with torch.no_grad():
        original = brain.net(x)
    def scores(y):
        return .4*y[:,:3]+y[:,3:]
    for _ in range(steps):
        out = brain.net(x)
        # Encourage path inspection before impact while preserving the critic
        # and the previous policy on ordinary frames.
        loss = -scores(out[risk]).log_softmax(1)[:,0].mean()
        loss += F.mse_loss(out[~risk],original[~risk])*2
        loss += F.mse_loss(out[:,3:],original[:,3:])*4
        brain.opt.zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(brain.net.parameters(),1.)
        brain.opt.step()
        brain.updates += 1
    print("Conflict frames",int(risk.sum()),"of",len(x))
    for y in [original,brain.net(x).detach()]:
        action = scores(y).argmax(1)
        print("Path, watch, pursue",action[risk].bincount(minlength=3).tolist(),
              "ordinary",action[~risk].bincount(minlength=3).tolist())


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source",type=Path)
    parser.add_argument("destination",type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    ck = torch.load(args.source/"latest.pt",map_location="cpu",weights_only=True)
    brain = Decision(ck["decision"])
    rows = list(map(json.loads,(args.source/"metrics.jsonl").read_text().splitlines()))
    refine(brain,rows)
    ck["decision"] = brain.state()
    args.destination.mkdir(parents=True)
    torch.save(ck,args.destination/"latest.pt")
