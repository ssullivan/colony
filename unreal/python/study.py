"""Matched offline branch evaluation. Run after trials.py."""
import argparse
import json
import numpy as np
import torch
from torch.nn import functional as F
from skill_brain import Selector, ARMS
from trials import ROOT


def pool(eyes):
    return torch.from_numpy(eyes).reshape(*eyes.shape[:-2],32,8,32,8).float().mean((-1,-3))/255


def load(path):
    with np.load(path) as d:
        eyes = pool(d["eyes"])
        sensors = torch.from_numpy(d["sensors"])
        valid, reached, hit, closest, steps = [torch.tensor(d[k]).view(2,3).float()
                                             for k in ("valid","arrived","contact","closest","steps")]
        utility = 2*reached - hit - .5*closest - .002*steps
        def target(index):
            image = F.avg_pool2d(eyes[:,index],8).flatten(1)
            return torch.cat((image,sensors[:,index,:1]/20),1).view(2,3,33)
        # Rows 0 and 3 share the prefix of all turns in their respective climb.
        return (eyes[::3,:8], sensors[::3,:8], utility, reached, hit, closest, valid,
                target(7)[:,0], target(9))


def batch(paths):
    return tuple(torch.stack(x) for x in zip(*(load(p) for p in paths)))


def decide(model, data, mode="seen", fit=False):
    eyes, sensors, utility, _, hit, _, valid, climb_future, turn_future = data
    if mode == "blind":
        eyes = torch.zeros_like(eyes)
    if mode == "eyes_only":
        sensors = torch.zeros_like(sensors)
    loss = 0.
    choices = []
    for climb in (True, False):
        if climb:
            x, s = eyes[:,0,:3], sensors[:,0,:3]
            cols = slice(0,2)
        else:
            x, s = eyes.flatten(0,1), sensors.flatten(0,1)
            cols = slice(2,5)
        q, pred = model(x, s, mode=="no_world")
        q = q[:,cols]
        choices.append(q.argmax(1))
        if not fit:
            continue
        if climb:
            y = utility.amax(-1)
            risk = (valid[:,:,0]<8).float()*hit[:,:,0]
            future = climb_future
            available = valid[:,:,0]>=8
            mask = torch.ones_like(y,dtype=torch.bool)
        else:
            y = utility.flatten(0,1)
            risk = hit.flatten(0,1)
            future = turn_future.flatten(0,1)
            available = valid.flatten(0,1)>=10
            mask = valid.flatten(0,1)>=8
        def avg(error, keep):
            return (error*keep).sum()/keep.sum().clamp_min(1)
        loss = loss + avg((q-y).square(), mask)
        loss = loss + avg(-(y.softmax(1)*q.log_softmax(1)),mask)*3
        if pred is not None:
            p = pred[:,cols]
            loss = loss + avg((p[...,:33]-future).square().mean(-1),available)
            loss = loss + avg(F.binary_cross_entropy_with_logits(p[...,33],risk,reduction="none"),mask)
    c,t = choices
    return loss, 3*c + t.view(-1,2).gather(1,c[:,None]).flatten()


def metrics(data, idx):
    reached, hit, closest = [x.flatten(1).gather(1,idx[:,None]) for x in data[3:6]]
    return dict(arrived=int(reached.sum()), contacts=int(hit.sum()),
                closest=round(closest.mean().item(),3), actions=idx.tolist())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs",type=int,default=60)
    ap.add_argument("--seed",type=int,default=42)
    ap.add_argument("--arms",nargs="+",choices=ARMS,default=ARMS)
    ap.add_argument("--standard-split",action="store_true")
    args = ap.parse_args()
    torch.set_num_threads(1)
    train, test = [sorted(ROOT.glob(k+"????.npz")) for k in ("2","3")]
    if args.standard_split:
        train = [ROOT/f"{20000+i}.npz" for i in range(48)]
        test = [ROOT/f"{30000+i}.npz" for i in range(12)]
    assert train and test
    out = ROOT/f"fit-{len(train)}-{len(test)}-{args.seed}-{args.epochs}"
    out.mkdir(exist_ok=True)
    a,b = batch(train),batch(test)
    scores = {f"fixed{i}":metrics(b,torch.full((len(test),),i)) for i in range(6)}
    scores["oracle"] = metrics(b,b[2].flatten(1).argmax(1))
    print(out,scores,flush=True)
    for arm in args.arms:
        torch.manual_seed(args.seed)
        model = Selector(arm)
        opt = torch.optim.AdamW(model.parameters(),lr=.003)
        for e in range(args.epochs):
            loss,_ = decide(model,a,fit=True)
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
            opt.step()
        model.eval()
        with torch.no_grad():
            result = {mode:metrics(b,decide(model,b,mode)[1])
                      for mode in ["seen","blind","eyes_only"]+(["no_world"] if model.world else [])}
            result["train"] = metrics(a,decide(model,a)[1])["arrived"]
            result["params"] = sum(p.numel() for p in model.parameters())
            scores[arm] = result
            print(arm, result["train"], result["seen"],result["blind"]["arrived"],flush=True)
            torch.save(model.state_dict(),out/f"{arm}.pt")
            (out/"scores.json").write_text(json.dumps(dict(train=[p.stem for p in train],
                 test=[p.stem for p in test],scores=scores),indent=2))


if __name__ == "__main__":
    main()
