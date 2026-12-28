"""Short-horizon attention and steering decisions from measured cues."""
from collections import deque
import json
import torch
from torch import nn
from torch.nn import functional as F

MODES = ("path","watch","pursue")
WINDOW = 5


def features(track,pose,stats,speed):
    # Planner statistics always come from the preceding tick.
    y,p,dy,dp,confidence,age,size = track
    gap = stats.get("clearance")
    return torch.tensor([abs(y),abs(p),abs(dy),abs(dp),confidence,age,size,
                         abs(pose[0])/32,abs(pose[1])/22,speed/1.6,
                         float(gap is not None),min(1.,gap) if gap is not None else 0.,
                         stats.get("stop",0.),stats.get("penalty",0.)/5,
                         stats.get("points",0)/100,float(stats.get("changed",False))],
                        dtype=torch.float32).clamp(-2,2)


class Decision:
    """Shared network. Three prior logits plus three action value estimates."""
    def __init__(self,state=None):
        with torch.random.fork_rng(devices=[]):
            torch.manual_seed(472)
            self.net = nn.Sequential(nn.Linear(16,24),nn.Tanh(),nn.Linear(24,6))
        self.opt = torch.optim.Adam(self.net.parameters(),lr=.003)
        self.rng = torch.Generator().manual_seed(492)
        self.replay = deque(maxlen=4096)
        self.updates = self.examples = 0
        if state:
            self.net.load_state_dict(state["model"])
            self.opt.load_state_dict(state["optimizer"])
            self.rng.set_state(state["rng"])
            self.updates,self.examples = state["updates"],state["examples"]
            self.replay.extend(state["replay"])

    def state(self):
        return dict(model=self.net.state_dict(),optimizer=self.opt.state_dict(),rng=self.rng.get_state(),
                    updates=self.updates,examples=self.examples,replay=list(self.replay))

    def warm_start(self,path):
        # Historical observations supervise the prior, never used at deployment.
        # Relabel only within an episode, excluding the aftermath of first impact.
        rows = [json.loads(line) for line in path.read_text().splitlines()]
        samples,labels = [],[]
        for i in range(len(rows[0]["seeds"])):
            for j,r in enumerate(rows):
                prior = rows[j-1] if j and rows[j-1]["seeds"][i]==r["seeds"][i] else None
                if prior is None or prior["events"][i][1]:
                    continue
                future = []
                for q in rows[j:j+15]:
                    if q["seeds"][i]!=r["seeds"][i]:
                        break
                    future.append(q)
                track = r["object_memory"][i]
                danger = any(q["events"][i][1] for q in future)
                steady = sum(q["object_memory"][i][4]>.65 and q["object_memory"][i][5]==0
                             for q in future[:5])>=3
                action = 0 if danger or track[4]<.25 else 2 if steady else 1
                samples.append(features(track,r["eye_pose"][i],prior["passage"][i],prior["speed"][i]))
                labels.append(action)
        x,y = torch.stack(samples),torch.tensor(labels)
        for _ in range(100):
            logits,values = self.net(x).chunk(2,1)
            loss = F.cross_entropy(logits,y)+values.square().mean()
            self.opt.zero_grad()
            loss.backward()
            self.opt.step()
        print("Attention prior examples",len(y),torch.bincount(y).tolist(),flush=True)

    @torch.no_grad()
    def choose(self,x,explore=False):
        logits,values = self.net(x).chunk(2)
        if explore and torch.rand((),generator=self.rng)<.28:
            return int(torch.randint(3,(),generator=self.rng))
        return int((.4*logits+values).argmax())

    def learn(self,x,action,reward):
        self.replay.append((x.clone(),action,reward))
        self.examples += 1
        if len(self.replay)<16:
            return
        indices = torch.randint(len(self.replay),(31,),generator=self.rng).tolist()+[-1]
        contexts,actions,targets = zip(*(self.replay[i] for i in indices))
        pred = self.net(torch.stack(contexts))[:,3:].gather(1,torch.tensor(actions)[:,None])
        loss = F.smooth_l1_loss(pred.flatten(),torch.tensor(targets,dtype=torch.float32))
        self.opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(self.net.parameters(),1.)
        self.opt.step()
        self.updates += 1


class Focus:
    """Local state for one swimmer. Keep outcome windows separate across resets."""
    def __init__(self):
        self.mode = "path"
        self.context = None
        self.remaining = 0
        self.pursue = False
        self.reward = 0.

    def apply(self,brain,fish,env,s,explore):
        track = s[19:26].tolist()
        if fish.escape.phase:
            self.mode,self.pursue = "escape",False
            return
        if self.context is None or self.remaining<=0:
            self.context = features(track,s[15:17].tolist(),fish.map.stats,fish.speed)
            self.action = brain.choose(self.context,explore)
            self.remaining,self.reward = WINDOW,0.
        self.remaining -= 1
        self.mode = MODES[self.action]
        self.pursue = self.mode=="pursue"
        identity = fish.odom.recognition
        # Retain the existing bounded search glances while the sphere is lost.
        if fish.attention.mode!="search":
            if self.mode=="path" or abs(float(s[6]))>.35:
                env.aim = (0.,0.)
            elif identity.bearing is not None:
                yaw,pitch = torch.rad2deg(s[19:21]).clamp(-18,18)
                env.aim = (float(yaw),float(pitch))
            fish.attention.mode = self.mode
        # Increase the weight of measured clearance while watching the path.
        fish.map.caution = (1.35,1.12,1.)[self.action]

    def outcome(self,brain,progress,hit,arrival,end,confirmed,clean):
        if self.context is None:
            return
        self.reward += min(.15,max(-.15,progress))+.025*int(confirmed)-3.*int(hit)
        if arrival:
            self.reward += 2. if clean else .4
        if self.remaining<=0 or end or hit:
            brain.learn(self.context,self.action,self.reward)
            self.context = None
