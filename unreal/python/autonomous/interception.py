"""Default controller for first contact with painted, rotating spheres."""
from .live import load_bundle
from .runtime import Body, Independent, make_world
from .policy import load_student
from .outer_split import MOTION
from .spin_trial import CLOCK, TURN, STUDENT, WORLD, LEAD, VisualSteering, load_timing, load_pursuit, Pace
from . import phase_guard
from .facet_control import VARIANTS, HULL_ARMS, SURFACE_ARMS


def options(visual, clock, lead, name='intercept', path=MOTION):
    """Fresh optical memory, speed controller and pursuit state per approach."""
    timing = Pace(clock, visual.sight, track=True)
    timing.correction = phase_guard.control(clock, name, path)
    return dict(steering=visual, timing=timing, motion=phase_guard.motion(name)(lead))


class Interceptor:
    """Share frozen networks across swims. No target metadata enters the policy."""
    def __init__(self):
        bundle = load_bundle(WORLD)
        self.world = make_world(bundle)
        self.paths = bundle['paths']
        self.student = load_student(STUDENT, bundle['world'], bundle['vision'])
        self.visual = VisualSteering(TURN, STUDENT)
        self.clock = load_timing(CLOCK, self.visual)
        self.lead = load_pursuit(LEAD, self.visual)

    def new_swim(self, limit_ticks=1355):
        if type(limit_ticks) is not int or limit_ticks < 1:
            raise ValueError('Expected a positive tick budget')
        return Independent(self.world, self.student, Body(self.paths), limit_ticks, True,
                           **options(self.visual, self.clock, self.lead))


def verify(root, arm='intercept', facets=None, recorded_arm=None, shapes=None, period_filter=None,
           *, collect_changes=False):
    """Check the reusable API against the commands of a full recorded panel."""
    import numpy as np
    import torch
    from .live import trial_limit
    from .replay import recordings
    torch.set_num_threads(1)
    pilot = Interceptor()
    factory = None
    if arm in VARIANTS:
        from .facet_control import DEFAULT_READER, experiment
        facets = facets or DEFAULT_READER
        factory = experiment(pilot.visual,pilot.clock,pilot.lead,facets,arm)
    if arm == 'routed':
        from .shape_intercept import make_factory
        factory = make_factory(pilot.visual, pilot.clock, pilot.lead)
    source = recorded_arm or arm
    changes = {}
    if collect_changes and (not recorded_arm or recorded_arm==arm):
        raise ValueError('A comparison requires a different recorded arm')
    count = ticks = 0
    swims = [e for e in recordings(root) if e['arm']==source]
    if collect_changes and len({e['task']['seed'] for e in swims})!=len(swims):
        raise ValueError('Comparing commands requires distinct seeds')
    if shapes or period_filter:
        from .facet_report import select
        swims = select(swims,shapes,period_filter)
    with torch.inference_mode():
        for e in swims:
            limit = trial_limit(e['task'])
            if factory is not None:
                fish = Independent(pilot.world, pilot.student, Body(pilot.paths), limit, True, **factory())
                control = vars(fish.timing).get('recurrent') if fish.timing is not None else None
                if e.get('recurrent_sha256')!=(control.net.sha256 if control else None):
                    raise ValueError('Replay requires the original recurrent controller')
                approach = control.approach if control else None
                if e.get('clock_sha256')!=(approach.sha256 if approach else None):
                    raise ValueError('Replay requires the original contact clock')
                if e.get('response_sha256')!=getattr(approach,'response_sha256',None):
                    raise ValueError('Replay requires the original motor response model')
                if e.get('risk_sha256')!=getattr(approach,'risk_sha256',None):
                    raise ValueError('Replay requires the original first-contact risk model')
                if 'facet_sha256' in e and fish.timing.facet_sha256!=e['facet_sha256']:
                    raise ValueError('Facet replay requires the original reader weights')
                if 'polar_sha256' in e and fish.timing.polar_sha256!=e['polar_sha256']:
                    raise ValueError('Ring replay requires the original polar weights')
                if e.get('speed_sha256')!=getattr(getattr(fish.timing,'speed_model',None),'sha256',None):
                    raise ValueError('Speed replay requires the original terminal model')
                if e.get('flight_sha256')!=getattr(getattr(fish.timing,'flight_model',None),'sha256',None):
                    raise ValueError('Feedback replay requires the original contact model')
                ranker = getattr(getattr(fish.timing,'hull_plan',None),'ranker',None)
                if e.get('pose_sha256')!=getattr(ranker,'sha256',None):
                    raise ValueError('Replay requires the original pose ranking network')
                if 'window_sha256' in e:
                    policy = getattr(getattr(fish.timing,'hull_plan',None),'policy',None)
                    if e['window_sha256']!=getattr(policy,'sha256',None):
                        raise ValueError('Replay requires the original window policy')
                if 'edge_sha256' in e:
                    outline = getattr(getattr(fish.timing,'hull_plan',None),'outline',None)
                    if e['edge_sha256']!=getattr(getattr(outline,'correction',None),'sha256',None):
                        raise ValueError('Replay requires the original stereo calibration')
                    # Earlier variants did not use the blind model. Allow their
                    # commands to be compared with a newer controller.
                    blind_hash = getattr(getattr(outline,'blind_model',None),'sha256',None)
                    if (source==arm or 'blind_sha256' in e) and e.get('blind_sha256')!=blind_hash:
                        raise ValueError('Replay requires the original blind approach calibration')
                    if 'range_sha256' in e and source==arm:
                        if e['range_sha256']!=getattr(getattr(outline,'range_model',None),'sha256',None):
                            raise ValueError('Replay requires the original range correction')
                if e.get('landing_sha256')!=getattr(getattr(fish.timing,'landing_model',None),'sha256',None):
                    raise ValueError('Landing replay requires its original weights')
                if e.get('crossing_sha256')!=getattr(getattr(fish.timing,'crossing_model',None),'sha256',None):
                    raise ValueError('Crossing replay requires the original student weights')
                if e.get('error_sha256')!=getattr(getattr(fish.timing,'error_model',None),'sha256',None):
                    raise ValueError('Replay requires the original launch error calibration')
            else:
                fish = pilot.new_swim(limit)
            eyes = np.load(e['source'], mmap_mode='c')
            decisions = []
            expected = torch.cat((e['applied'], e['sent']), -1)
            if len(expected)!=len(e['sensors'])-1:
                raise ValueError('Inconsistent command and observation counts')
            for i, sensors in enumerate(e['sensors'][:-1].numpy()):
                step = fish.step(eyes[i].copy(), sensors, e['x'][i, 79:81].tolist())
                if not collect_changes and 'learner' in e:
                    for key in ('learner','mentor'):
                        torch.testing.assert_close(step[key],e[key][i],rtol=0,atol=0)
                    if step['use_learner']!=bool(e['use_learner'][i]):
                        raise ValueError('Different recovery handoff')
                if collect_changes and not torch.equal(step['executed'],expected[i]):
                    # Later frames are no longer valid for this controller.
                    changes[e['task']['seed']] = i
                    break
                decisions.append(step['executed'])
            if collect_changes and e['task']['seed'] in changes:
                continue
            torch.testing.assert_close(torch.stack(decisions), expected, rtol=0, atol=0)
            if e['arm'] in HULL_ARMS or (arm==source and arm in SURFACE_ARMS):
                def search(trace):
                    return [(i,*p['params'],p['angle'],p['seconds'],p['cost'])
                            for i,r in enumerate(trace) for key in ('hull_plan','hull_revision')
                            if (p:=r.get(key)) is not None]
                if e.get('ring_drive'):
                    recorded = e.get('ring_plan',[])
                    actual = fish.timing.hull_plan.ring_log
                else:
                    recorded = e['outer']
                    actual = fish.timing.correction.trace
                recorded_plans,actual_plans = search(recorded),search(actual)
                if len(recorded_plans)!=len(actual_plans):
                    raise ValueError('Changed number of plan revisions')
                for expected_plan,replayed_plan in zip(recorded_plans,actual_plans):
                    np.testing.assert_allclose(expected_plan,replayed_plan,atol=1.e-7,rtol=0)
            if 'clock_event' in e and e['clock_event']!=fish.timing.recurrent.approach.event:
                raise ValueError('Contact forecast differs on replay')
            if 'flight_sha256' in e:
                def updates(trace):
                    return [(i,r['flight_inputs'],r['flight_point'],r['flight_shift'])
                            for i,r in enumerate(trace) if 'flight_point' in r]
                if updates(e['outer'])!=updates(fish.timing.correction.trace):
                    raise ValueError('Contact feedback differs on replay')
            if 'landing_sha256' in e:
                def shifts(trace):
                    return [(i,r['landing_m'],r['landing_shift'],r['landing_inputs'],
                             r.get('corner_gap_m'),r.get('corner_advance_s'))
                            for i,r in enumerate(trace) if 'landing_m' in r]
                if shifts(e['outer'])!=shifts(fish.timing.correction.trace):
                    raise ValueError('Landing forecast differs on replay')
            count += 1
            ticks += len(decisions)
    if count == 0 and not changes:
        raise ValueError(f'No {source} swims in this panel')
    print(f'Exact commands on {count} swims and {ticks} decisions')
    if collect_changes:
        return changes


if __name__ == '__main__':
    import argparse
    from pathlib import Path
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('panel', type=Path)
    parser.add_argument('--arm', choices=('intercept','routed',*VARIANTS), default='intercept')
    parser.add_argument('--facets',type=Path,help='Faceted reader checkpoint used during collection')
    parser.add_argument('--recorded-arm',choices=VARIANTS,
                        help='Require exact agreement on a different recorded variant with the same weights')
    parser.add_argument('--shapes',nargs='+',help='Check only the requested shape recordings')
    parser.add_argument('--period-filter',type=float,nargs='+',help='Check only the requested periods')
    args = parser.parse_args()
    verify(args.panel,args.arm,args.facets,args.recorded_arm,args.shapes,args.period_filter)
