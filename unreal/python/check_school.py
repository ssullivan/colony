"""Frozen-snapshot check on the isolated study worker, never on training channels."""
import argparse
import json
from pathlib import Path
import torch
from online_study import Policy
from school import Fish,observe
from trials import Study
from world import World,plan
from motion import orient_route,restore_motion


def swim(env,fish,policy,model,updates,seed,correct,motion=None):
    obs,info = env.reset(seed=seed)
    fish.reset()
    best = info["distance"]
    changed = 0
    for tick in range(195):
        route = fish.route(obs,policy)
        command = route[0]
        if correct:
            x,s = fish.temporal(obs)
            route = orient_route(motion,x[None],route[None],s[None],[fish])[0]
            actions,_,_ = plan(model,x[None],s[None],route[None],fish.previous[None],
                               updates,fish.drift[None])
            command = actions[0]
            fish.previous = command-route[0]
            fish.drift += .05*fish.previous
            changed += int(fish.previous.abs().max()>1e-4)
        a = fish.pilot.command(obs["sensors"],[1.6,0.,*command.tolist()])
        obs,_,win,_,info = env.step(a)
        fish.t += 1
        best = min(best,info["distance"])
        if win or info["hits"]:
            break
    return dict(seed=seed,replan=correct,clean=bool(win and not info["hits"]),
                hit=bool(info["hits"]),steps=tick+1,changed=changed,closest=best)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint",type=Path)
    p.add_argument("--count",type=int,default=6)
    p.add_argument("--only-replan",action="store_true")
    args = p.parse_args()
    torch.set_num_threads(1)
    ck = torch.load(args.checkpoint,map_location="cpu",weights_only=True)
    print("snapshot updates",ck["counters"][1],flush=True)
    world = World()
    world.restore(ck["world"])
    world.passes = ck.get("passes",2)
    world.eval()
    policy = Policy(Path(ck["nav"]),False)
    fish = Fish(ck["body"],world.retina is not None)
    env = Study(full=True)
    try:
        for i in range(args.count):
            for enable in ((True,) if args.only_replan else (False,True)):
                print(json.dumps(swim(env,fish,policy,world,ck["counters"][1],
                                      9801031+i*75317,enable,restore_motion(ck))),flush=True)
    finally:
        env.close()
