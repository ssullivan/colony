"""Select one consistent stereo outline from learned and geometric evidence."""
import numpy as np
from boundary import UNIT,refine,stereo_ok
from surface_aim import silhouette

VERSION = 1
METHODS = ('learned','geometric')
OFFSETS = np.array([-4.,-1.5,1.5,4.],dtype='f')
EYES = np.arange(2)[:,None,None]
FEATURES = ('geometric','support','edge','isolation','radius_delta','vertical_delta',
            'center_change','size_change','size')


def evidence(images,boxes,disks,support,method):
    # Probe through the edge, and test for clutter on both sides of it.
    r = disks[:,2]
    offsets = r[:,None,None]+OFFSETS
    pixels = disks[:,None,None,:2]+UNIT[:,None]*offsets[...,None]
    valid = ((pixels>=0.)&(pixels<=255.)).all(axis=(2,3))
    uv = np.rint(pixels).astype(np.int32).clip(0,255)
    samples = images[EYES,uv[...,1],uv[...,0]].astype('f')
    diff = abs(np.diff(samples,axis=2))
    edge = np.minimum(diff[:,:,1]/32.,1.)*valid
    contrast = float(edge.mean(1).min())
    isolation = float((edge*(diff[:,:,1]>np.maximum(diff[:,:,0],diff[:,:,2]))).mean(1).min())
    scale = max(8.,float(r.mean()))
    return np.array([float(method=='geometric'),support,contrast,isolation,
                     abs(r[0]-r[1])/scale,abs(disks[0,1]-disks[1,1])/scale,
                     np.linalg.norm(boxes[:,:2]-disks[:,:2],axis=1).max()/scale,
                     abs(np.log(r/boxes[:,2])).max(),np.log(scale)])


def candidates(net,eyes,pair):
    boxes = np.asarray(pair,dtype='f')[:,:3]
    if boxes.shape!=(2,3) or not np.isfinite(boxes).all() or np.any((boxes[:,2]<5)|(boxes[:,2]>103)):
        return {}
    images = np.asarray(eyes)
    options = {}
    learned = refine(net,images,boxes)
    if learned is not None:
        disks,support = learned
        options['learned'] = disks,evidence(images,boxes,disks,support,'learned')
    fits = [silhouette(image,*box,evidence=True) for image,box in zip(images,boxes)]
    if all(f is not None for f in fits):
        disks = np.asarray([f[0] for f in fits])
        if stereo_ok(disks):
            support = min(f[1] for f in fits)
            options['geometric'] = disks,evidence(images,boxes,disks,support,'geometric')
    return options


class Selector:
    def __init__(self,data):
        if data['version']!=VERSION or data['features']!=list(FEATURES):
            raise ValueError('Unknown hybrid selector or feature format')
        self.center,self.scale,self.coef = [np.array(data[k],float) for k in ('center','scale','coef')]
        self.bias = float(data['bias'])
        self.threshold = float(data['threshold'])
        if (any(a.shape!=(len(FEATURES),) or not np.isfinite(a).all()
                for a in (self.center,self.scale,self.coef)) or min(self.scale)<=0
                or not np.isfinite(self.bias) or not 0.<self.threshold<1.):
            raise ValueError('Invalid hybrid confidence weights')

    def confidence(self,x):
        z = np.clip((x-self.center)/self.scale,-4.,4.)
        return float(1./(1.+np.exp(-np.clip(z@self.coef+self.bias,-30.,30.))))

    def select(self,options,meta):
        scores = {method:self.confidence(x) for method,(_,x) in options.items()}
        meta.update(boundary_scores=scores,boundary_method='coarse')
        if not scores:
            return None
        best = max(scores,key=scores.get)
        if scores[best]<self.threshold:
            return None
        meta['boundary_method'] = best
        return options[best][0],scores[best]


def validate(data,parent_hash,rim):
    if (data['parent']!=parent_hash or data['boundary']!=rim.get('boundary_hash')
            or data['vision']!=rim['boundary']['meta']['vision'] or not data['seeds']):
        raise ValueError('Hybrid selector requires its original world, boundary network and optics')
    return Selector(data)
