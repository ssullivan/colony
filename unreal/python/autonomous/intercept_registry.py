"""Construct a fresh optical controller and motion model for every live or replay swim."""
from .arrival_planner import PLANNERS,Station,make_control,make_motion,FinalMotion
from .arc_bank import PlaneTrack
from .intercept_models import MODELS
from .outer_control import Outer
from .pursuit import Motion
from .mark_pursuit import MarkControl,MarkMotion
from .sync_drive import Synchronizer,SyncMotion

SYNC=('sync','sprint','anchor','vector')
EXPERIMENTS=(*MODELS,*PLANNERS,'plane','precision','edge','buffer',*SYNC)


def control(clock,name,path,mask=0):
    if name in SYNC:
        return Synchronizer(clock,name,path,mask)
    if name in ('edge','buffer'):
        return MarkControl(clock,name,path,mask)
    if name not in ('plane','precision'):
        return make_control(clock,name,path,mask)
    c=Outer(clock,'adaptive',path,mask) if name=='plane' else Station(clock,'joint',path,mask)
    c.memory=PlaneTrack()
    return c


def motion(name):
    if name in SYNC:
        return SyncMotion
    if name in ('edge','buffer'):
        return MarkMotion
    if name=='plane':
        return Motion
    if name=='precision':
        return FinalMotion
    return make_motion(name)


def sources(arms):
    names=[]
    if set(arms).intersection(SYNC):
        names+=['sync_drive','arc_bank','intercept_registry']
        if 'vector' in arms:
            names+=['mark_pursuit']
    if set(arms).intersection(('edge','buffer')):
        names+=['mark_pursuit','intercept_registry']
    if set(arms).intersection(EXPERIMENTS):
        names.append('intercept_models')
    if set(arms).intersection(PLANNERS+('precision',)):
        names.append('arrival_planner')
    if set(arms).intersection(('plane','precision')):
        names+=['arc_bank','intercept_registry']
    return tuple(names)
