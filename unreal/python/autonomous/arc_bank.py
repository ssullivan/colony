"""Signed multi-glimpse regression in a plane through the optical pole."""
from collections import deque
import math
import numpy as np
from .outer_memory import AngularTrack
from .adaptation import TIME
from .policy import DT


class PlaneTrack(AngularTrack):
    """Use weighted principal directions and a robust fit across whole turns."""
    def __init__(self):
        super().__init__()
        self.history=deque(maxlen=200)
        self.stable=None
        self.arc_start=0

    def advance(self,normal):
        curve=super().advance(normal)
        if normal is not None and normal[0]<-.62 and np.isfinite(normal).all():
            if self.history and self.tick-self.history[-1][0]>3:
                self.arc_start=self.tick
            self.history.append((self.tick,*normal))
            if self.rate is not None and len(self.history)>=5:
                self.refine()
        if self.rate is None or self.stable is None:
            return curve
        age=(self.tick-self.last)*DT
        theta=self.angle+age*self.rate
        self.phase=np.array([math.cos(theta),math.sin(theta)])
        self.confidence=math.exp(-.5*(self.sigma(1.)/.6)**2-.35*min(6,self.rejected))
        return np.cos(theta+self.rate*TIME) if self.confidence>.02 else None

    def refine(self):
        data=np.asarray(self.history)
        data=data[data[:,0]>=self.tick-700]
        if len(data)<5:
            return
        current=data[:,0]>=self.arc_start
        t=(data[:,0]-self.tick)*DT
        transverse=data[:,2:]
        eig,basis=np.linalg.eigh(transverse.T@transverse)
        axis=basis[:,-1]
        if axis@self.axis<0:
            axis=-axis
        phi=np.arctan2(transverse@axis,-data[:,1])
        across=not current.all()
        if across:
            if self.stable is None:
                return
            last,old,rate,prior_axis=self.stable
            if prior_axis@axis<.94:
                return
            expect=old+rate*((self.tick-last)*DT+t)
            phi+=math.tau*np.rint((expect-phi)/math.tau)
            # A sustained innovation allows a restart on the new arc.
            if np.median(np.abs(phi[current]-expect[current]))>.55 and current.sum()>=6:
                self.history=deque([tuple(row) for row in data[current]],maxlen=200)
                self.stable=None
                return
        a=np.stack((np.ones_like(t),t),axis=1)
        weights=np.ones(len(t))
        for _ in range(3):
            b=a.T*weights
            cov=np.linalg.inv(b@a)
            angle,rate=cov@b@phi
            residual=phi-angle-rate*t
            weights=np.minimum(1.,.025/np.maximum(1e-6,np.abs(residual)))
        rms=math.sqrt(np.average(residual**2,weights=weights))
        if not .20<rate<10 or rms>.055 or abs(residual[-1])>.10:
            return
        if across and abs(rate-self.stable[2])>.2*self.stable[2]:
            return
        self.axis=axis
        self.angle=math.remainder(float(angle),math.tau)
        self.rate=float(rate)
        self.last=self.tick
        self.rejected=0
        self.stable=self.tick,self.angle,self.rate,axis
        self.cov=cov*max(rms,.019)**2+np.diag([.015**2,(.012*rate)**2])


def compare(root):
    from .outer_audit import worker_log,write,angle
    from propulsion_report import events
    from .outer_memory import normal_at
    from .replay import recordings
    state,_,_,_=events(worker_log(root))
    rows=[]
    for e in recordings(root):
        if e['arm'] not in ('adaptive','reference'):
            continue
        keys=e['ack'].tolist()
        for name,m in [('adaptive',AngularTrack()),('plane',PlaneTrack())]:
            for i,(_,_,n) in enumerate(e['general']):
                pred=m.advance(n)
                if m.rate is None:
                    continue
                error=angle(normal_at(m,0.),state[keys[i]][:3])
                rows.append(dict(seed=e['seed'],mode=e['task']['mode'],name=name,tick=i,age=(i-m.last)*DT,
                                 phase_deg=error,rate_abs=abs(math.tau/e['task']['spin'][0]-m.rate),
                                 usable=pred is not None,final=i==len(keys)-1))
    write(root/'planes.csv',rows)
    for name in ('adaptive','plane'):
        for group,selector in [('final',lambda r:r['final']),('old',lambda r:r['age']>=4)]:
            block=[r for r in rows if r['name']==name and selector(r)]
            if block:
                print(root.name,name,group,len(block),
                      np.mean([[r['phase_deg'],r['rate_abs']] for r in block],axis=0).round(4))


if __name__=='__main__':
    import argparse
    from pathlib import Path
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('roots',type=Path,nargs='+')
    for root in p.parse_args().roots:
        compare(root)
