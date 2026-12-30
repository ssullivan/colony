"""Learn future intercept points from a causal stereo track history."""
from collections import deque
import numpy as np
import torch
from torch import nn

STEPS = 50
KNOTS = np.arange(5,STEPS+1,5)


class History:
    def __init__(self):
        self.buf = deque(maxlen=21)

    def push(self,p):
        if 'goal' not in p:
            self.buf.clear()
            return None
        self.buf.append(np.r_[np.asarray(p['position'])-[6.8,0,0],p['velocity']])
        if len(self.buf)<6:
            return None
        return np.r_[np.concatenate([self.buf[max(0,len(self.buf)-1-i)] for i in (0,5,10,15,20)]),
                     p['age'],p['confidence'],np.sqrt(sum(p['variance'])),len(self.buf)/21].astype('f')


class InterceptNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(34,64),nn.SiLU(),nn.Linear(64,64),
                                 nn.SiLU(),nn.Linear(64,len(KNOTS)*3))

        # Calibrate the 60 cm interception probability as a function of
        # proposed separation, track uncertainty and time into the rollout.
        self.contact = nn.Sequential(nn.Linear(4,12),nn.SiLU(),nn.Linear(12,1))

    def logits(self,gap,t,age,sigma):
        inputs = torch.stack(torch.broadcast_tensors(gap,t,age,sigma),-1)
        return (0.6-gap)*6 + self.contact(inputs).squeeze(-1)

    def forward(self,x):
        return self.net(x).reshape(-1,len(KNOTS),3)


class JointIntercept:
    def __init__(self,net):
        self.net = net
        self.history = History()

    def apply(self,controller,odom,passage):
        p = controller.meta
        x = self.history.push(p)
        if x is None or p['age']>.45 or controller.objective!='pursuit':
            return
        from world import joint_rollout
        # Network predicts target locations in the swimmer's odometry frame.
        # Interpolate the learned knots, anchored at the latest stereo track.
        knots = self.net(torch.from_numpy(x)[None])[0].detach().numpy()+[6.8,0.,0.]
        start = np.asarray(p['position'])+np.asarray(p['velocity'])*p['age']
        points = np.vstack((start,knots))
        forecast = np.stack([np.interp(np.arange(1,STEPS+1),np.r_[0,KNOTS],c) for c in points.T],1)
        target = (forecast-odom.x)@odom.R
        fish = joint_rollout(passage,target)
        # Evaluate equal-time separation along every powered and passive path.
        gap = np.linalg.norm(fish-target[None],axis=2)
        prob = self.net.logits(torch.tensor(gap,dtype=torch.float32),
                               torch.arange(1,STEPS+1)*.05,torch.tensor(x[30]),torch.tensor(x[32])).sigmoid()
        cost = gap+.002*np.arange(STEPS)[None]-.35*prob.detach().numpy()
        path,tick = np.unravel_index(cost.argmin(),cost.shape)
        aim = forecast[tick]
        p.update(planned_fish=(fish[path,tick]@odom.R.T+odom.x).tolist(),
                 planned_target=aim.tolist())
        trust = min(1.,len(self.history.buf)/18)*max(0.,1-p['age']/.5)
        controller.goal += trust*(aim-controller.goal)
        p.update(goal=controller.goal.tolist(),joint_tick=int(tick+1),joint_path=int(path),
                 joint_probability=float(prob[path,tick]),joint_gap=float(gap[path,tick]),joint_trust=trust,
                 target_knots=knots.tolist(),fish_knots=(fish[path,KNOTS-1]@odom.R.T+odom.x).tolist())


def restore(path):
    state = torch.load(path,map_location='cpu',weights_only=True)
    net = InterceptNet()
    net.load_state_dict(state['weights'])
    return JointIntercept(net.eval()),state['meta']
