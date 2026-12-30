"""Unit tests for the decision, binocular tracker, and paired design."""
from types import SimpleNamespace as NS
import unittest

import numpy as np

from binocular import Rig
from decision_audit import phase_error
from decision_report import bootstrap,overview,qualify
from decision_panel import make_manifest,validate_manifest,design,OPTIONS
from rotation_panel import BLOCK_MASK,MOVING
from sector_tracker import candidates,SectorTracker,wrap,guidance
from steering_decision import DecisionAim,launch_inputs,select,FEATURES
from test_contact_feedback import model,sample
from train_steering_decision import MARGIN,validate


class Panel(unittest.TestCase):
    def test_splits(self):
        d = make_manifest({123,145},1721)
        validate_manifest(d)
        self.assertEqual(d,make_manifest({123,145},1721))
        all_blocks = set()
        for part,tasks in d['parts'].items():
            families = {x[0]&BLOCK_MASK for x in tasks}
            self.assertEqual(len(families)*4,len(tasks))
            self.assertFalse(families&all_blocks)
            all_blocks.update(families)
            orders,arms = design(dict(decision_part=part,decision_rule=dict(candidate='J')))
            self.assertEqual(sum(len(orders[i%len(orders)]) for i in range(len(tasks))),
                             96 if part in ('compare','validate') else 64)
            for one in orders:
                self.assertEqual(set(one),set(arms))
            if part=='compare':
                self.assertEqual(set(arms),set(OPTIONS+'CL'))
                for i in range(0,len(orders),2):
                    self.assertEqual(orders[i],orders[i+1][::-1])
        d['parts']['validate'][:4] = d['parts']['collect-a'][:4]
        with self.assertRaises(ValueError):
            validate_manifest(d)

    def test_ridge_by_block(self):
        rows = []
        for i in range(16):
            for j,path in enumerate(MOVING):
                hit = ([0,1],[1,0],[0,0],[1,1])[j]
                x = [0.]*len(FEATURES)
                x[0] = float(j>=2)
                x[3] = float(j==0)
                rows.append(dict(block=i,path=path,seed=i*4+j,gain=hit[1]-hit[0],
                                 x=x,hit=hit,touch=[1,1]))
        result = validate(rows)
        self.assertEqual(result['rule']['kind'],'ridge')
        self.assertEqual(result['comparison']['ridge']['marks'],48)
        self.assertEqual(result['comparison']['margin']['marks'],32)
        for r in rows:
            if r['gain']==-1:
                r.update(hit=[1,1],gain=0)
        self.assertEqual(validate(rows)['rule']['kind'],'margin')

    def test_candidate_requires_independent_gains(self):
        arms = 'LCNGKJ'
        attempts = []
        for i in range(16):
            trials = {a:dict(touched=1,marked=int(i<3 or (a in 'KJ' and i==12)),
                             error_deg=17.,schedule={}) for a in arms}
            attempts.append(trials)
        groups = {key:overview(attempts,arms) for key in ('all','sphere','torus')}
        stats = {a:dict(p95_ms=75.,p95_within_budget=True) for a in arms}
        self.assertEqual(qualify(groups,stats),'K')
        stats['K']['p95_within_budget'] = False
        groups['torus']['J']['marks'] = 2
        self.assertIsNone(qualify(groups,stats))
        self.assertEqual(bootstrap(attempts,arms,'N')['K']['blocks'],[0,0,0,1])

    def test_margin_and_missing(self):
        t = sample()
        p = dict(contact_m=[-.4,0.,0.],remaining_s=1.,turn_yz=[0.,0.],
                 reach=.9,spread_m=.03)
        x = launch_inputs(t,p,.1)
        self.assertEqual(len(x),len(FEATURES))
        self.assertFalse(select(MARGIN,x)['allow'])
        x[1] = -.1
        self.assertTrue(select(MARGIN,x)['allow'])
        self.assertFalse(select(MARGIN,None)['allow'])
        self.assertIsNone(launch_inputs(dict(t,mark=None),p,.1))
        self.assertEqual(launch_inputs(t,p,.1),launch_inputs(dict(t,seed=99,truth='secret'),p,.1))

    def test_decide_once(self):
        a = DecisionAim(335,None,model(),MARGIN,dict(decision=True,sector=True))
        t = sample()
        passage = NS(pilot=NS(envelope=NS(commands=[0.],pending=[0.])))
        c = NS(meta=dict(patch_age_s=.1),goal=t['goal'])
        a.feedback(c,None,passage,t)
        self.assertFalse(a.choice['allow'])
        a.feedback(c,None,passage,dict(t,tick=30,mark=[0.,1.,0.]))
        self.assertFalse(a.choice['allow'])
        self.assertEqual(c.goal,t['goal'])
        self.assertNotIn('feedback',c.meta)


class Sector(unittest.TestCase):
    def test_both_directions_and_wrapping(self):
        for sign in (-1,1):
            m = SectorTracker()
            for i in range(0,61,2):
                a = sign*(2.9+i*.05)
                if 20<i<35:
                    continue
                m.add(i,[(wrap(a),1.),(wrap(a+np.pi),.1)])
            s = m.state(70,1.5)
            self.assertAlmostEqual(s['omega'][0],sign,delta=.01)
            self.assertAlmostEqual(wrap(np.arctan2(s['mark'][2],s['mark'][1])-sign*6.4),0.,delta=.01)
            self.assertIsNone(m.state(150,0.))
            m.add(62,[(a+np.pi,1.)])
            self.assertAlmostEqual(m.state(62,1.)['omega'][0],sign,delta=.01)

    def test_ambiguous_sectors(self):
        m = SectorTracker()
        for i in range(0,51,2):
            m.add(i,[(i*.05,1.),(i*.05+np.pi,1.)])
        self.assertEqual(len(m.tracks),2)
        self.assertIsNone(m.state(51,.2))
        self.assertEqual(guidance(dict(sample(),sigma=.8),m,.2)['source'],'abstain')

    def test_stereo_and_eye_motion(self):
        from odometry import rotate
        rig = Rig(85.,.06,0.)
        yy,xx = np.mgrid[:256,:256]
        for yaw,pitch,cx,cy in [(0.,0.,128,128),(.25,-.1,148,140),(-.15,.15,90,65)]:
            odom = NS(R=rotate([0.,pitch,yaw]),rig=rig,pose=[5.,-3.])
            R = odom.R@rig.camera(odom.pose,1).numpy()
            # Independent inverse projection of a painted plane.
            rays = np.stack((np.full_like(xx,float(rig.focal),dtype=float),xx-127.5,127.5-yy),axis=2)@R.T
            center = np.array([rig.focal,cx-127.5,127.5-cy])@R.T
            local = rays*center[0]/np.where(abs(rays[...,0:1])<1.e-6,1.,rays[...,0:1])-center
            az = np.arctan2(local[...,2],local[...,1])
            img = np.where(abs(wrap(az-2.98))<np.pi/7,45,200).astype('uint8')
            boxes = [[cx,cy,42]]*2
            seen = candidates([img,img],boxes,odom)
            self.assertTrue(seen)
            self.assertLess(abs(wrap(seen[0][0]-2.98)),.12)
            self.assertFalse(candidates([img,np.zeros_like(img)],boxes,odom))
            self.assertFalse(candidates([img,img],[[1,1,3]]*2,odom))

    def test_recovery_requires_stable_estimate(self):
        from sector_gap import assess
        truth = {i:[0.,1.,0.] for i in range(7)}
        rows = [dict(ack=i,relative=i-2,old=None if i in (1,3) else [0.,1.,0.],
                     new=[0.,1.,0.]) for i in range(7)]
        scores = assess(rows,truth)
        self.assertEqual(scores['new']['recovery_s'],0.)
        self.assertAlmostEqual(scores['old']['recovery_s'],.1)
        self.assertFalse(scores['old']['last_blind'])

    def test_signed_angle(self):
        def normal(deg):
            return [0.,np.cos(np.radians(deg)),np.sin(np.radians(deg))]
        self.assertAlmostEqual(phase_error(normal(-177),normal(179),True),4.)
        self.assertAlmostEqual(phase_error(normal(179),normal(-177),True),-4.)
        self.assertAlmostEqual(phase_error(normal(179),normal(-177),False),4.)
        self.assertIsNone(phase_error(None,normal(-177),True))
