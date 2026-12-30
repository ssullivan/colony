"""Checks for the tilted-axis calibration and the moving painted-target panel."""
from types import SimpleNamespace as NS
import unittest
import numpy as np
import torch

from moving_contact import CenterMotion,MovingContactAim,sector,painted_sector
from propulsion_report import surface
from propulsion_trial import rotation_controller,rotation_order
from rotation_panel import MOVING,check_motion,panel,tilt
from rotation_memory import HALF
from rotation_report import waits
from tilted_contact import inputs,correction
from train_tilted_contact import fit


class Panels(unittest.TestCase):
    def test_matched_translation(self):
        first = list(panel('oscillating',184427,2,[]))
        self.assertEqual(len(set(r[0] for r in first)),8)
        for group in (first[:4],first[4:]):
            self.assertEqual(tuple(r[1] for r in group),MOVING)
            self.assertEqual({(s>>16)%32 for s,*_ in group},{(group[0][0]>>16)%32})
            self.assertEqual(len({tilt(s) for s,*_ in group}),1)
            self.assertEqual(len({s&0xffff for s,*_ in group}),1)
            self.assertEqual([t[2] for t in group],[0,0,193,193])
        changed = list(panel('oscillating',184427,2,{first[0][0]}))
        self.assertNotIn(first[0][0],[r[0] for r in changed])

    def test_angular_diversity_and_separation(self):
        training = list(panel('oblique',184207,3,[]))
        seen = {x[0] for x in training}
        validation = list(panel('oblique',184319,1,seen))
        self.assertFalse(seen.intersection(x[0] for x in validation))
        self.assertEqual(len(seen),12)
        self.assertTrue(all(15<=abs(tilt(seed))<=75 for seed in seen))
        self.assertEqual({seed&6 for seed in seen},{0,2,4,6})

    def test_motion_verifier_rejects_wrong_plane(self):
        t = np.arange(1,100)*.05
        centers = np.tile([700.,80.,505.],(len(t),1))
        centers[:,1] += 65*np.sin(2*np.pi*t/6.4)
        mark = np.stack([0*t,np.cos(2*np.pi*t/6),np.sin(2*np.pi*t/6)],1)
        check_motion(0,'spinRingH',193,centers,mark)
        with self.assertRaises(AssertionError):
            check_motion(0,'spinRingV',193,centers,mark)
        with self.assertRaises(ValueError):
            check_motion(0,'spinRingV',0,centers,mark)

    def test_sector_is_on_the_tube_not_in_the_hole(self):
        self.assertEqual(surface([1,9.35,33.15,0.,0,1,0],HALF,ring=True)['marked'],1)
        self.assertEqual(surface([0,0.,0.,42.5,0,1,0],HALF,ring=True)['marked'],0)
        with self.assertRaises(ValueError):
            surface([1,0.,0.,0.,0,1,0],HALF,ring=True)
        with self.assertRaises(ValueError):
            surface([1,0.,0.,42.5,0,1,0],HALF,ring=True)

    def test_first_power_on_ring_is_not_a_hemisphere_return(self):
        data = [dict(wait=i<10,power=i>=10,speed=0.,travel=.02,
                     angle=130 if i<13 else 20,fix=True) for i in range(17)]
        self.assertFalse(waits(data,ring=True)[0]['returned'])

    def test_sensor_ring_measurement(self):
        y,x = np.mgrid[:256,:256]-128.
        mask = (np.abs(np.arctan2(y,x))<=HALF)&(np.abs(np.hypot(x,y)-39.)<11.)
        image = np.where(mask,16,204).astype('u1')
        box = [128.,128.,50.]
        n,_ = sector(image,box)
        self.assertGreater(n[1],.98)
        self.assertIsNone(sector(np.zeros_like(image),box))
        odom = NS(R=np.eye(3),pose=None,rig=NS(camera=lambda pose,side:torch.eye(3)))
        self.assertIsNone(painted_sector([image,np.rot90(image)],[box,box],odom))
        n,q = painted_sector([image,image],[box,box],odom)
        self.assertGreaterEqual(q,.84)

    def test_center_predicts_either_direction_through_a_gap(self):
        for dim in (1,2):
            motion = CenterMotion()
            def x(j):
                p = np.array([7.,.1,-.3])
                p[dim] += .54*np.sin(j*.05*2*np.pi/5.7+.43)
                return p
            for j in range(110):
                if j%7:
                    motion.add(j,x(j))
            self.assertLess(np.linalg.norm(motion.at(122,1.)-x(142)),.12)

    def test_timing_uses_only_available_features(self):
        x = inputs(np.linspace(.75,2.,10),[0.,.75,.66],.43)
        weights = fit(x,.25*np.ones(len(x)))
        result = correction(dict(weights=weights),np.array([1.1,1.4]),np.array([0.,.75,.66]),.43)
        np.testing.assert_allclose(result,.25,atol=.05)
        self.assertEqual(correction(dict(weights=[10.,0,0,0,0]),1.,[0,1,0],.43),.65)

    def test_launch_diagnostic_separates_aim_and_timing(self):
        from rotation_report import moving_diagnostics
        # Estimate world coordinates have an arbitrary origin. One second
        # later the target has moved 30 cm. The predicted mark points right
        # but the plan aims above the opening.
        rows = [dict(ack=2*i,position=[8.,1.,2.],prediction={}) for i in range(21)]
        rows[0]['prediction'] = dict(mark_center=[15.,1.,2.],center_prediction=[15.,1.3,2.],
                                     predicted_mark=[0.,1.,0.],patch_omega=[0.,0.,0.],
                                     meeting_point=[15.,1.3,2.3315],ring_vote=True)
        xyz = {0:np.array([0.,0.,0.,700.,0.,0.]),40:np.array([500.,0.,0.,700.,30.,0.])}
        patch = {40:np.array([1,9.35,33.15,0.,0.,1.,0.])}
        trial = dict(touched=1,first_s=1.05,schedule=dict(commit_s=0.))
        d = moving_diagnostics(rows,xyz,True,trial,patch)
        self.assertAlmostEqual(d['launch_mark_error_deg'],0.)
        self.assertAlmostEqual(d['launch_aim_sector_deg'],90.)
        self.assertEqual(d['motion_samples'],1)
        self.assertAlmostEqual(d['center_shift_mae_m'],0.)
        self.assertAlmostEqual(d['stationary_shift_mae_m'],.30)

    def test_simultaneous_forecast_for_both_shapes(self):
        spec = dict(rotation_panel='oscillating',rotation_timing=dict(weights=[.1,0,0,0,0]))
        self.assertEqual(rotation_order(spec),('L',))
        a = rotation_controller(spec,'L',335)
        self.assertIsInstance(a,MovingContactAim)
        e = NS(speed=0.,delay=0,limit=1.,nominal=1.,yaw_limit=1.,side_current=0.,
               side=0.,current=0.,scale=1.,measures={'stop_m':.22},
               forecast=lambda u:np.nan_to_num(u)/1.6)
        for tick in range(65):
            a.path.add(tick,[2.,.4*np.sin(.05*tick),.15])
        odom = NS(tick=65,x=np.zeros(3),R=np.eye(3))
        for ring in (False,True):
            a.ring = ring
            n,w = (np.array([0.,1.,0.]),np.array([1.,0.,0.])) if ring else (
                np.array([-1.,0.,0.]),np.array([0.,0.,1.]))
            result = a.proposals(odom,e,a.path.at(65),.42,180,(n,w,.05,.03),None)
            self.assertTrue(np.isfinite(result[0]).any())
            self.assertTrue(np.isfinite(result[1]).all())
            if ring:
                self.assertEqual(np.abs(result[-1][...,0]).max(),0.)


if __name__=='__main__':
    unittest.main()
