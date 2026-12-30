"""Replay the archived body curriculum with wider hidden layers."""
import argparse
from pathlib import Path
import torch
from body import Body,update,evaluate


def fit(checkpoint,out,width=4):
    torch.set_num_threads(1)
    if out.exists():
        raise FileExistsError(out)
    source = torch.load(checkpoint,map_location='cpu',weights_only=True)['body']
    old = torch.load(source,map_location='cpu',weights_only=True)
    count,fish,seed = old['updates'],old['fish'],old['seed']
    torch.manual_seed(seed)
    net = Body(width)
    # Start the random curriculum at the identical offset. Require the
    # original weights to be reproduced before comparing different widths.
    torch.manual_seed(seed)
    compact = Body()
    start = torch.get_rng_state()
    for model in (compact,net):
        torch.set_rng_state(start)
        opt = torch.optim.Adam(model.parameters(),lr=.012)
        for i in range(1,count+1):
            if i==int(.8*count):
                opt.param_groups[0]['lr'] = .002
            loss = update(model,opt,fish)
            if i%100==0 or i==count:
                print(sum(p.numel() for p in model.parameters()),i,loss,evaluate(model),flush=True)
        if model is compact:
            for k,v in model.state_dict().items():
                torch.testing.assert_close(v,old['model'][k])
    out.parent.mkdir(exist_ok=True,parents=True)
    torch.save(dict(model=net.state_dict(),width=width,updates=count,fish=fish,
                    seed=seed,metrics=evaluate(net)),out)


def compare(checkpoint,course,wide_body,wide_course):
    """Fresh simulated commands and currents, independent of model selection."""
    from train_course import rollout as fin_rollout
    from body import rollout
    from pilot import Pilot
    from course_hold import load_course
    torch.set_num_threads(1)
    path = torch.load(checkpoint,map_location='cpu',weights_only=True)['body']
    results = {}
    with torch.no_grad(), torch.random.fork_rng():
        for name,b,c in [('current',path,None),('compact',path,course),('wide',wide_body,wide_course)]:
            body = Pilot(b).net
            net = load_course(c,b) if c else None
            torch.manual_seed(88713)
            errors = rollout(body,4096,60)[1]
            torch.manual_seed(11824)
            _,metrics = fin_rollout(net,body,4096,80,baseline=net is None)
            result = dict(params=sum(p.numel() for m in (body,net) if m for p in m.parameters()),
                          angle_deg=float(errors[0]),speed_mps=float(errors[1]),
                          straight_cm=float(100*metrics[0]),turn_cm=float(100*metrics[2]),
                          glide_cm=float(100*metrics[4]))
            results[name] = result
    return results


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('checkpoint',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--width',type=int,default=4)
    p.add_argument('--course',type=Path)
    p.add_argument('--wide-course',type=Path)
    args = p.parse_args()
    if args.course or args.wide_course:
        if not args.course or not args.wide_course:
            p.error('Provide both course checkpoints to compare')
        print(compare(args.checkpoint,args.course,args.out,args.wide_course))
    else:
        fit(args.checkpoint,args.out,args.width)
