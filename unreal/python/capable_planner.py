"""Plan surface crossings using this swim's performance estimates."""
import numpy as np
import torch
from strategic import Strategy,orbit,features,DT,INTERVAL,HORIZON

# Initial drive, then full effort. The economy, brake and reverse drives
# remain closed loop, while glide commands zero thrust regardless of speed.
OPTIONS = (('cut',0,0),('economy',1,8),('glide',4,8),('glide',4,16),
           ('brake',2,8),('wait',2,16),('reverse',3,8))
DELAY = np.array([n for _,_,n in OPTIONS])
REQUESTS = np.where(np.arange(50)<DELAY[:,None],
                    np.array([1.6,.8,np.nan,np.nan,0.,0.,-.9])[:,None],1.6)


def progress(e):
    speed = e.forecast(REQUESTS)
    # Extend the final transient toward the estimated *usable* cruise speed.
    t = np.arange(1,HORIZON-speed.shape[1]+1)*DT
    decay = (.55+1.4*abs(e.limit-e.current))*e.scale/.9
    tail = e.limit+(speed[:,-1:]-e.limit)*np.exp(-decay*t)
    speed = np.column_stack((speed,tail))
    return np.cumsum((speed+np.column_stack((np.full(len(speed),e.speed),speed[:,:-1])))*(.5*DT),1)


def summary(p,ok,score,labels):
    p['opportunities'] = dict(reachable=int(ok.sum()),tested=ok.size,
        best={name:round(float(row.min()),3) if np.isfinite(row.min()) else None
              for name,row in zip(labels,score)})


class Capable(Strategy):
    @torch.no_grad()
    def search(self,p,odom,passage,c):
        now = odom.tick
        e = passage.pilot.envelope
        fit = orbit(self.obs,now)
        if fit is None or len(self.body)<6 or fit[1]<.25 or c.goal is None:
            return None
        points,trust,w,a,err = fit
        ticks = np.arange(10,min(self.max_ticks-now,HORIZON)+1,INTERVAL)
        if not len(ticks):
            return None
        delta = points[ticks-1]-odom.x
        if c.ring:
            delta[:,1:] *= (1.-.78*c.radius/np.maximum(.05,np.linalg.norm(delta[:,1:],axis=1)))[:,None]
        velocity = (self.body[-1]-self.body[0])/.25
        x = features(delta,velocity,odom.R[:,1],passage.thrust)
        eta = e.travel(self.eta(torch.from_numpy(x)).numpy(),x[:,0])
        angle = np.arccos(((delta@odom.R[:,0])/np.maximum(.01,x[:,0])).clip(-1.,1.))
        turn = angle/e.yaw_limit+e.delay*DT
        # Displacement lost during the turn, relative to a straight launch.
        loss = turn*(1.-np.cos(angle))*.5
        surface = .14+c.radius*(.22 if c.ring else 1.)
        gap = np.maximum(0.,x[:,0]-surface)
        distance = progress(e)[:,ticks-1]
        reach = distance-loss*e.limit
        physical = (reach-gap)/e.limit
        learned = ticks*DT-eta+.65*surface/e.limit-(distance[0]-distance)/e.limit
        slack = .72*physical+.28*learned
        cost = abs(slack)+.35*np.maximum(-slack,0.)+.035*ticks*DT*(2.-trust)+.08*angle
        cost[1:] += .046
        cost -= np.array([0.,.025,.07,.12,.01,.02,0.])[:,None]
        ok = (physical>=-.10)&(ticks>=DELAY[:,None]+5)&(ticks*DT>=turn)
        if now<self.cooldown or trust*e.confidence<.32:
            ok[1:] = False
        cost[~ok] = np.inf
        summary(p,ok,cost,['cut','economy','short_glide','long_glide','brake','wait','reverse'])
        j,k = np.unravel_index(cost.argmin(),cost.shape)
        if not np.isfinite(cost[j,k]) or abs(slack[j,k])>.85:
            return None
        action,index,delay = OPTIONS[j]
        return dict(start=int(now),launch=int(now+delay),deadline=int(now+ticks[k]),
                    action=action,drive=index,point=(odom.x+delta[k]).tolist(),
                    trust=trust,eta=float(eta[k]),omega=w,alpha=a,error=err,
                    slack=float(slack[j,k]),cost=float(cost[j,k]),
                    immediate=float(cost[0].min()) if ok[0].any() else None,
                    forecast=points[4::5].tolist())

    def timed(self,c,odom,passage):
        p = c.meta
        if c.goal is None or not p.get('windows') or 'gap' not in p:
            return
        e = passage.pilot.envelope
        t = np.asarray(p['windows'])
        # First surface crossing only. Do not count a later re-contact or
        # a close approach as success. Use measured pulse phase for timing.
        dist = progress(e)
        crossed = dist>=p['gap']
        i = crossed.argmax(1)
        valid = crossed.any(1)
        before = np.where(i==0,0.,dist[np.arange(len(i)),i-1])
        step = dist[np.arange(len(i)),i]-before
        eta = DT*(i+np.clip((p['gap']-before)/np.maximum(.001,step),0.,1.))
        cost = abs(eta[:,None]-t)+.025*t
        cost[~valid] = np.inf
        summary(p,valid[:,None] & (cost<.25),cost,
                ['cut','economy','short_glide','long_glide','brake','wait','reverse'])
        if not valid.any():
            return
        j,k = np.unravel_index(cost.argmin(),cost.shape)
        name,drive,delay = OPTIONS[j]
        p.update(strategy=name,launch=int(odom.tick+delay),deadline=int(odom.tick+round(t[k]/DT)),
                 predicted_touch_s=float(eta[j]),window_s=float(t[k]))
        passage.crossing = (name,(c.goal-odom.x)@odom.R,float(t[k]),e.confidence,
                            float(eta[j]),e.limit/e.nominal,drive,4.)

    def guide(self,c,odom,passage):
        if c.objective=='timed-touch':
            self.timed(c,odom,passage)
            return
        self.short_goal = None if c.goal is None else c.goal.copy()
        super().guide(c,odom,passage)
        e = passage.pilot.envelope
        if self.plan is None or passage.crossing is None:
            # Short-horizon pursuit and learned lead still compete when
            # there is insufficient evidence for a long curved forecast.
            return
        plan = self.plan
        now = odom.tick
        point = np.asarray(plan['point'])
        gap = max(0.,np.linalg.norm(point-odom.x)-.14-c.radius*(.22 if c.ring else 1.))
        remaining = (plan['deadline']-now)*DT
        if gap>max(e.limit,e.speed)*remaining+.20 and e.confidence>.5:
            c.meta.update(cancelled=True,cancel_reason='outside_envelope')
            c.goal = self.short_goal
            c.meta['goal'] = c.goal.tolist() if c.goal is not None else None
            passage.crossing = self.plan = None
            self.release = 0
            return
        holding = now<self.release
        drive = plan['drive'] if holding else 0
        weight = 7. if holding else 3. if gap>.6 else .5
        passage.crossing += (drive,weight)
        c.meta['meeting_point'] = point.tolist()
