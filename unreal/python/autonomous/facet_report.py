"""Score matched facet panels and forecast errors without feeding labels to the pilot."""
import argparse
from pathlib import Path
import numpy as np
from propulsion_report import events
from .outer_audit import clocks, worker_log, write
from .outer_memory import normal_at
from .replay import recordings
from .policy import DT
from .arc_bank import PlaneTrack
from .facet_memory import FaceTrack


def forecast(episode, state, memory, horizon=1.5):
    keys = episode['ack'].tolist()
    step = round(horizon/DT)
    errors = []
    for i,(_,_,normal) in enumerate(episode['general']):
        memory.advance(None if normal is None else np.asarray(normal))
        if i+step>=len(keys):
            break
        if memory.rate is not None and memory.confidence>.2:
            direction = normal_at(memory,step*DT)
            cosine = state[keys[i+step]][:3] @ direction
            errors.append(float(np.degrees(np.arccos(np.clip(cosine,-1,1)))))
    return len(errors),round(float(np.median(errors)),2) if errors else None


def report(panels,out,contacts_only=False,shapes=None):
    from .solid_trial import conditions
    if out.exists():
        raise FileExistsError(out)
    rows = []
    reference = None
    for panel in panels:
        episodes = recordings(panel)
        if shapes:
            episodes = [e for e in episodes if e['task']['lesson'] in shapes]
            if {e['task']['lesson'] for e in episodes}!=set(shapes):
                raise ValueError('Missing requested shape in '+panel.name)
        tasks = [e['task'] for e in episodes]
        if reference is not None and tasks!=reference:
            raise ValueError('Panels must have identical tasks in the same order')
        reference = tasks
        log = worker_log(panel)
        frames,contacts = clocks(log)
        if not contacts_only:
            state,_,_,_ = events(log)
        for e in episodes:
            task = e['task']
            first,last = int(e['ack'][0]),int(e['ack'][-1])
            elapsed = contacts[last]-frames[first][0] if last in contacts else None
            row = dict(arm=e['arm'],shape=task['lesson'],period=task['spin'][0],
                       axis=task['mode'][-1],seed=task['seed'],terminal=e['terminal'],
                       angle_deg=e.get('error_deg'),seconds=elapsed,
                       cost_s=elapsed if e['terminal']=='paint' else task['limit_ticks']*DT)
            if e['terminal']=='paint' and elapsed is None:
                raise ValueError('Missing first-contact time')
            if contacts_only:
                row.update(conditions(task['seed'],task['lesson']))
                if 'speed_sha256' in e:
                    row['neural_ticks'] = sum(z['mode_sync']=='neural' for z in e.get('outer',[]))
            elif 'general' in e:
                for label,model in [('plane',PlaneTrack()),('face',FaceTrack())]:
                    count,error = forecast(e,state,model)
                    row[label+'_count'] = count
                    row[label+'_median_deg'] = error
            rows.append(row)
        print(panel.name, sum(e['terminal']=='paint' for e in episodes),'/',len(tasks),flush=True)
    write(out,rows)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    parser.add_argument('--shapes',nargs='+',help='Compare matching shape subsets in every panel')
    parser.add_argument('--contacts-only',action='store_true',
                        help='Report signed rotation and starting angles instead of fitting diagnostic forecasts')
    report(**vars(parser.parse_args()))
