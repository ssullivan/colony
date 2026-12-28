"""Online two-action contextual bandit for scheduling where the eyes look."""
import torch

WIDTH = 10
WINDOW = 6  # 300 ms at 20 Hz


class Scheduler:
    """Ridge regression per action, updated only after observing its outcome."""
    def __init__(self,state=None):
        self.gram = torch.eye(WIDTH,dtype=torch.float64).repeat(2,1,1)*2
        self.rhs = torch.zeros(2,WIDTH,dtype=torch.float64)
        self.counts = torch.zeros(2,dtype=torch.long)
        self.rng = torch.Generator().manual_seed(72819)
        if state is not None:
            self.gram.copy_(state["gram"])
            self.rhs.copy_(state["rhs"])
            self.counts.copy_(state["counts"])
            self.rng.set_state(state["rng"])

    def state(self):
        return dict(gram=self.gram,rhs=self.rhs,counts=self.counts,rng=self.rng.get_state())

    def choose(self,context,explore):
        values = torch.linalg.solve(self.gram,self.rhs.unsqueeze(-1)).squeeze(-1)@context
        if explore and torch.rand((),generator=self.rng)<.30:
            return int(torch.randint(2,(),generator=self.rng))
        return int(values.argmax())

    def update(self,context,action,reward):
        self.gram[action] += torch.outer(context,context)
        self.rhs[action] += context*reward
        self.counts[action] += 1


class Attention:
    """Per-fish memory. All decision features come from cameras or body sensors."""
    def __init__(self):
        self.action = 0
        self.context = None
        self.away = self.age = self.switches = self.tracking = 0
        self.reward = 0.
        self.mode = "path"

    def decide(self,learner,view,old,pose,sensors,demand,explore=False):
        angle = float(pose.norm())
        self.away = self.away+1 if angle>7 else 0
        self.age = self.age+1 if self.action else 0
        if self.context is None:
            if angle<2 and demand.norm()<2:
                self.action = 0
                self.mode = "path"
                return (0.,0.)
            speed = min(1.,float(sensors[5:8].norm()))
            flow = min(1.,float((view-old).abs().mean())*10)
            disparity = min(1.,float((view[0]-view[1]).abs().mean())*15)
            interest = min(1.,float((demand-pose).norm())/15.)
            self.context = torch.tensor([1.,angle/40.,min(self.away/12,1.),
                min(self.age/12,1.),interest,speed,flow,disparity,
                float(demand.norm())/40.,float(self.action)],dtype=torch.float64)
            choice = learner.choose(self.context,explore)
            self.switches += int(choice!=self.action)
            self.action = choice
            self.remaining = WINDOW
            self.reward = 0.
            self.goal = demand.clone()
            self.start = pose.clone()
            self.stale = min(self.away/10,1.)
        self.mode = "target" if self.action else "path"
        self.tracking += self.action
        return demand.tolist() if self.action else (0.,0.)

    def outcome(self,learner,pose,progress=0.,hit=False,arrival=False,end=False,train=False):
        if self.context is None:
            return
        self.remaining -= 1
        self.reward += 1.5*progress-2.*int(hit)+2.*int(arrival)
        if self.remaining and not end:
            return
        # Reward acquiring the visual proposal and refreshing the forward view.
        # Use actual encoder displacement, never simulator target coordinates.
        gain = ((self.start-self.goal).norm()-(pose-self.goal).norm()).item()/30
        forward = (self.start.norm()-pose.norm()).item()/30
        reward = self.reward+.45*gain+(.12+.85*self.stale)*forward
        if train:
            learner.update(self.context,self.action,reward)
        self.context = None
