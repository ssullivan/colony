"""Compare tilt estimators at the first neural speed request on moving cubes."""
import argparse
import csv
from pathlib import Path

import numpy as np

from .facet_memory import FaceTrack
from .replay import recordings
from .solid_trial import conditions


def tilt(axis):
    return float(np.degrees(np.arctan2(abs(axis[1]),abs(axis[0]))))


def estimates(memory):
    data = np.asarray(memory.history)
    xy = data[:,2:]
    # Differencing removes a constant offset within each glimpse. Avoid
    # taking differences across gaps where the face may have turned away.
    steps = np.diff(xy,axis=0)[np.diff(data[:,0])==1]
    def principal(points):
        if not len(points) or np.linalg.norm(points)<1.e-6:
            return tilt(memory.axis)
        return tilt(np.linalg.eigh(points.T@points)[1][:,-1])
    return [tilt(memory.axis),principal(xy-xy.mean(axis=0)),principal(steps)]


def samples(paths):
    for path in paths:
        for e in recordings(path):
            if e['arm']!='rim_entry' or e['task']['lesson']!='cube':
                raise ValueError('Expected clearance cube panel')
            memory = FaceTrack()
            for i,row in enumerate(e['outer']):
                if i>=4:
                    memory.advance(e['general'][i][2])
                if row['mode_sync']=='neural':
                    if not np.isclose(memory.rate,row['rate']):
                        raise ValueError('Spin replay mismatch')
                    yield [e['seed'],abs(conditions(e['seed'],'cube')['tilt_deg']),*estimates(memory)]
                    break
            else:
                raise ValueError('Missing approach')


def compare(train,test):
    families = [r[0]%(61<<22) for r in train+test]
    if len(set(families))!=len(families):
        raise ValueError('Repeated start family')
    x = np.asarray(train)[:,2:]
    y = np.asarray(train)[:,1]
    z = np.asarray(test)[:,2:]
    residual = y-x[:,0]
    # Fit the residual in degrees, keeping the original slope as a prior.
    scale = x.std(0).clip(1.)
    a = (x-x.mean(0))/scale
    weights = np.linalg.solve(a.T@a+len(x)*np.eye(3),a.T@residual)
    bias = z[:,0]+residual.mean()
    pred = bias+(z-x.mean(0))/scale@weights
    return np.column_stack((test,bias.clip(0,90),pred.clip(0,90)))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--train',nargs='+',type=Path,required=True)
    parser.add_argument('--test',nargs='+',type=Path,required=True)
    args = parser.parse_args()
    rows = compare(list(samples(args.train)),list(samples(args.test)))
    names = ['seed','tilt_deg','original','centered','steps','bias','ridge']
    with args.output.open('w',newline='') as f:
        writer = csv.writer(f)
        writer.writerow(names)
        for row in rows:
            writer.writerow([int(row[0]),*row[1:]])
    for name,col in zip(names[2:],rows.T[2:]):
        print(name,np.mean(abs(col-rows[:,1])),np.sum((col-45)*(rows[:,1]-45)<0))


if __name__=='__main__':
    main()
