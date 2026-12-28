"""Compare identical sensor streams. Depth truth never enters odometry."""
from pathlib import Path
import argparse
import numpy as np
import torch
from descriptor import Descriptor
from odometry import Odometry
from fit_odometry_detector import load,rotation


@torch.no_grad()
def recognition(folder,net):
    from fit_descriptor import pairs
    torch.manual_seed(126)
    results = []
    for triple,angles in pairs(folder,with_angles=True):
        # Compare the exact reprojection with a nearby 2 to 5 px distractor.
        scores = [angles]
        for features in (triple.reshape(-1,3,11,11)[:,:,1:-1,1:-1].flatten(2),
                         triple,net(triple)):
            if features.size(-1)!=32:
                features = torch.nn.functional.normalize(features-features.mean(2,keepdim=True),dim=2)
            anchor,correct,other = features.unbind(1)
            scores.append((((correct-other)*anchor).sum(1)>0).numpy())
        results.append(np.column_stack(scores))
    a = np.concatenate(results)
    for label,keep in (("all",a[:,0]>=0),("3+ degrees",a[:,0]>=3),("8+ degrees",a[:,0]>=8)):
        if keep.any():
            print(label,len(a[keep]),"correct % raw9 raw11 learned",np.round(100*a[keep,1:].mean(0),2))


def score(folder,weights):
    torch.set_num_threads(1)
    net = Descriptor(torch.load(weights,map_location="cpu",weights_only=True)).eval()
    recognition(folder,net)
    results = []
    for name,a in load(folder):
        o = Odometry(a["optics"],True)
        o.descriptor = net
        base = Odometry(a["optics"],True)
        for i,(eyes,pose,sensors) in enumerate(zip(a["eyes"],a["poses"],a["sensors"])):
            for q in [base,o]:
                q.step(eyes,pose,sensors)
            if i%3:
                continue
            uv,_,z = o.scans
            assert np.array_equal(uv,base.scans[0])
            u,v = uv.astype(int).T
            depth = a["depths"][i//3,v,u]
            label = a["labels"][i]
            rays = np.column_stack([np.ones(len(uv)),(uv-127.5)*[1,-1]/o.rig.focal])
            body = rays@o.rig.camera(pose,-1).numpy().T*depth[:,None]+o.mount
            # Mask moving sphere and background tank in both scores.
            static = np.linalg.norm(body@rotation(label).T+label[:3]-label[7:],axis=1)>.6
            keep = static&(depth>.35)&(depth<=8)
            results.extend(np.column_stack([depth,base.scans[2],z,o.adjusted])[keep])
    truth,baseline,new,changed = np.asarray(results).T
    for name,mask in [("all",truth>0),("near",truth<=3),("adjusted",changed>0)]:
        for z in (baseline,new):
            error = abs(truth-z)[mask]
            if len(error):
                print(name,len(error),"median mean p95 cm",np.round(np.array([np.median(error),error.mean(),np.percentile(error,95)])*100,3),
                      "within 10%",sum(error<=.1*truth[mask]))


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("weights",type=Path)
    score(**vars(parser.parse_args()))
