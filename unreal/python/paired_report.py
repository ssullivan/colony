"""Aggregate fixed-seed scores. Report both views individually."""
import argparse
import json
from pathlib import Path
import numpy as np


def metrics(root):
    paths=sorted(root.glob('[ABCDE]-*.pt'))
    if (root/'metrics.json').exists():
        return json.loads((root/'metrics.json').read_text())
    import torch
    return {p.stem:torch.load(p,weights_only=True)['metrics'] for p in paths}


def detector(root):
    d=metrics(root)
    cols=('all','small','outer','partial','hard','clear')
    report={}
    for arm in 'ABCDE':
        keys=[k for k in d if k.startswith(arm+'-')]
        if not keys:
            continue
        entry={}
        for mode in ('uniform','warped'):
            ms=[d[k][mode] for k in keys]
            row={col:float(np.mean([m[col]['recall'] for m in ms])) for col in cols}
            row['std']=float(np.std([m['all']['recall'] for m in ms]))
            row['fp']=float(np.mean([m['false_alarm'] for m in ms]))
            row['unthresholded']=float(np.mean([m['all']['localization'] for m in ms]))
            row['validation']=float(np.mean([m['validation'] for m in ms]))
            entry[mode]=row
            print(arm,mode,len(keys),*(round(100*v,1) for v in row.values()))
        entry['seeds']=keys
        report[arm]=entry
    if len(report)==5:
        val=lambda key:np.mean([report[key][view]['validation'] for view in ('uniform','warped')])
        winner=max(report,key=val)
        seed=max(report[winner]['seeds'],key=lambda k:np.mean([e['validation'] for e in d[k].values()]))
        report['validation_choice']=seed
        report['counts']={k:v['n'] for k,v in d[seed]['uniform'].items() if isinstance(v,dict)}
        print('validation',seed,report['counts'])
    return report


def classifier(root):
    run=json.loads((root/'report.json').read_text())
    d=run['metrics']
    groups={'current':['current'],'calibrated':['current_recalibrated'],
            'mixed':[k for k in d if k.startswith('mixed-')],
            'paired':[k for k in d if k.startswith('paired-')],
            'selected':[run['selected']]}
    report={}
    for name,keys in groups.items():
        report[name]={}
        for mode in ('uniform','warped'):
            row={col:float(np.mean([d[k][mode][col] for k in keys]))
                 for col in ('top1','small','outer','partial','correct_accepted','unknown_accepted')}
            report[name][mode]=row
            print(name,mode,*(round(100*v,1) for v in row.values()))
    return report


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('root',type=Path)
    ap.add_argument('--classifier',action='store_true')
    args=ap.parse_args()
    result=(classifier if args.classifier else detector)(args.root)
    (args.root/'summary.json').write_text(json.dumps(result,indent=2))
