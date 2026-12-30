import math
from pathlib import Path
from types import SimpleNamespace
import tempfile
import unittest
import numpy as np
import torch

from actuation_study import NORMAL,HEAVY,tokens
from body import Body,DT
from capable_planner import Capable,progress
from course_hold import DECAY,body_hash
from drive_response import prepared_response
from envelope import Envelope
from glide import passive_trace
from pilot import Pilot
from propulsion_report import surface,events
from propulsion_trial import tasks
from school import Fish
from speed_estimate import resistance,terminal
from strategic import preference
from surge import Surge,demand,restore
from surface_aim import dark_center,rotation,extrapolate,SurfaceAim


class Propulsion(unittest.TestCase):
    def setUp(self):
        torch.set_num_threads(1)
        torch.manual_seed(103)
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.path = Path(self.folder.name)/'body.pt'
        torch.save({'model':Body().state_dict()},self.path)
        self.pilot = Pilot(self.path)
        self.net = Surge().eval()
        self.e = self.pilot.envelope = Envelope(self.pilot,self.net,True)
        self.s = np.zeros(15)
        self.s[4] = 9.81
        self.e.observe(self.s)

    def test_modes_and_fraction(self):
        self.assertEqual(demand(.8,2.),(1.,'economy'))
        self.assertEqual(demand(1.6,2.),(2.,'maximum'))
        self.assertEqual(demand(.8,2.,fraction=-.25),(-.5,'cruise'))
        with self.assertRaises(ValueError):
            demand(0.,1.,fraction=1.2)
        with self.assertRaises(ValueError):
            demand(0.,1.,'invalid')
        self.assertEqual(self.pilot.command(self.s,[1.6,0.,0.,0.])[0],1.)
        self.assertEqual(self.pilot.command(self.s,[1.6,0.,0.,0.],glide=True)[0],0.)
        self.assertEqual(self.e.mode,'glide')

    def test_delayed_force_and_current(self):
        v = motor = 0.
        issued = [0.]*4
        for j in range(75):
            u = 1. if j<55 else .5
            issued.append(u)
            self.e.sent(u,0.)
            last = v
            for _ in range(6):
                motor += (1.-DECAY**(1/6))*(issued[j]-motor)
                v += DT/6*(2.1*.8*motor-1.7*resistance(v-.03))/.9
            self.s[2],self.s[11] = (v-last)/DT,motor
            self.e.observe(self.s)
            if j==54:
                self.assertAlmostEqual(self.e.top,terminal(1.7/.8,.03),delta=.04)
        self.assertEqual(self.e.delay,4)
        self.assertLess(abs(self.e.speed-v),1.e-5)
        self.assertGreater(self.e.confidence,.25)

    def test_overdue_calibration_loses_confidence(self):
        e = self.e
        e.quality = .8
        for _ in range(30):
            self.s[7] = 1.4
            e.observe(self.s)
        self.assertLess(e.confidence,.35)
        self.assertEqual(len(e.samples),0)

    def test_predicted_commands_match_neural_head(self):
        e = self.e
        e.motor,e.speed,e.current,e.scale,e.strength = .1,.75,.03,1.3,.85
        commands = [1.6,.8,0.,-.9]
        actual = e.forecast(np.array(commands)[:,None])[:,0]
        for v,cmd in zip(actual,commands):
            force = e.command(cmd)
            m = DECAY*e.motor+(1-DECAY)*force
            expected = e.speed+DT*(2.1*m*e.strength-e.scale*resistance(e.speed-e.current))/.9
            self.assertAlmostEqual(v,expected,places=6)

    def test_saturated_forecasts_preserve_motor_delay(self):
        # Compare the all-full fast path with the same rows in a mixed batch.
        e = self.e
        e.motor = -.35
        e.speed = .4
        for delay in (0,2,4):
            e.delay = delay
            paths = np.array([[0.,-.9]+[1.6]*48,[.8,np.nan]+[1.6]*48])
            mixed = np.vstack((paths,np.zeros(50)))
            np.testing.assert_allclose(e.forecast(paths),e.forecast(mixed)[:2],atol=1e-12,rtol=0.)

    def test_delayed_glide_and_forecast_cache(self):
        e = self.e
        e.delay = 3
        for _ in range(3):
            e.sent(.9,0.)
        e.profile()
        commands = torch.tensor([1.6,.8,0.,-.9])[:,None].repeat(1,50)
        passage = SimpleNamespace(pilot=self.pilot,thrust=0)
        response = prepared_response(passage,commands,0)
        self.assertTrue(torch.allclose(response[:,:3],response[:1,:3]))
        np.testing.assert_allclose(e.forecast([[math.nan]*50])[0],
                                   passive_trace(self.pilot,0.,50),atol=1.e-6)
        self.assertEqual(len(e._drives),1)
        e.observe(self.s)
        self.assertFalse(e._drives)

    def test_maximum_effort_displacement_and_braking(self):
        e = self.e
        e.speed = 1.1
        e.motor = .7
        e.profile()
        x = progress(e)
        self.assertEqual(x.shape,(7,180))
        self.assertTrue(np.isfinite(x).all())
        self.assertGreater(x[0,-1],x[3,-1])
        self.assertGreater(x[3,-1],x[5,-1])
        self.assertLess(e.measures['stop_m'],e.measures['glide_m'])
        self.assertGreater(e.measures['reverse_s'],e.measures['stop_s'])

    def test_timing_uses_only_visual_windows(self):
        c = SimpleNamespace(goal=np.array([2.,0,0]),meta={'gap':1.6,'windows':[1.7,3.2]})
        odom = SimpleNamespace(tick=5,x=np.zeros(3),R=np.eye(3))
        passage = SimpleNamespace(pilot=self.pilot)
        Capable(None).timed(c,odom,passage)
        self.assertIn(c.meta['window_s'],[1.7,3.2])
        self.assertIn(passage.crossing[6],range(5))
        self.assertEqual(c.meta['opportunities']['tested'],14)

    def test_drive_choice_does_not_replace_clearance(self):
        paths = torch.zeros(15,20,3)
        speed = torch.zeros(15,20)
        for i in range(5):
            plan = ('cut',[1,0,0],1.,.9,1.,1.,i,5.)
            score = preference(paths,speed,plan)
            self.assertEqual(int(score.argmax())//3,i)
            self.assertLess(score.max(),6.)

    def test_checkpoint_and_reset(self):
        fish = Fish(self.path)
        fish.surge_net = self.net
        fish.reset()
        first = fish.pilot.envelope
        first.sent(.9,.4)
        fish.reset()
        self.assertIsNot(first,fish.pilot.envelope)
        self.assertIs(fish.pilot.envelope,fish.pilot.speed_estimate)
        self.assertEqual(max(fish.pilot.envelope.commands),0.)
        file = self.path.with_name('surge.pt')
        torch.save(dict(format='surge-1',body=body_hash(self.path),model=self.net.state_dict()),file)
        self.assertFalse(restore(file,self.path).training)
        self.path.write_bytes(b'wrong')
        with self.assertRaises(ValueError):
            restore(file,self.path)

    def test_live_publication_excludes_environment_labels(self):
        import base64
        import json
        from propulsion_trial import publish
        root = Path(self.folder.name)
        obs = dict(position=[0,0,0],capability=self.e.stats(),action=[1.,0.,0.,0.],
                   command=[0.,0.],speed=1.6,glide=False,prediction={},control_ms=42.,
                   steering_gain=1.,fin=0.,distance=6.8,contacts_after=0)
        eyes = np.arange(2*256*256,dtype=np.uint8).reshape(2,256,256)
        publish({'arm':'M','output':root},123,[obs],eyes)
        record = json.loads((root/'live.json').read_text())
        self.assertNotIn('distance',record)
        self.assertNotIn('contacts_after',record)
        self.assertEqual(base64.b64decode(record['eyes']),eyes.tobytes())

    def test_held_out_panel(self):
        from open_water import speed_cases
        seeds = speed_cases(321,1,set())
        panel = list(tasks(seeds,False))
        self.assertEqual(len(set(r[0] for r in panel)),10)
        self.assertEqual([r[1] for r in panel[-2:]],['pulse','medium'])
        self.assertEqual(tokens('crossings',NORMAL),(0,6553700,8421504))
        self.assertEqual(tokens('rectangle',HEAVY)[1],250+(70<<16))
        self.assertEqual([x[3] for x in tasks(seeds,True)],['spin0','spin1','spin2','spin3'])


class RotatingSurface(unittest.TestCase):
    def test_contrast(self):
        y,x = np.mgrid[0:256,0:256]
        image = np.full((256,256),190,dtype=np.uint8)
        self.assertIsNone(dark_center(image,128,128,40))
        image[(x-136)**2+(y-132)**2<14**2] = 32
        np.testing.assert_allclose(dark_center(image,128,128,40),[.2,-.1],atol=.01)
        self.assertIsNone(dark_center(image,8,5,40))

    def test_shadow_is_not_a_painted_spot(self):
        y,x = np.mgrid[-128:128,-128:128]
        # A dark region with consistent binocular disparity and a broad
        # luminance gradient has no sharp circular paint boundary.
        image = (210-130*np.exp(-((x+5)**2+y**2)/(2*13**2))).astype(np.uint8)
        self.assertIsNone(dark_center(image,128,128,44))

    def test_limb_fit(self):
        from surface_aim import silhouette
        y,x = np.mgrid[-128:128,-128:128]
        image = np.full((256,256),130,dtype=np.uint8)
        image[x*x+y*y<40**2] = 210
        image[(x-5)**2+y*y<14**2] = 20
        np.testing.assert_allclose(silhouette(image,132,124,37),[128,128,40],atol=1.)

    def test_signed_angular_velocity_and_invisible_phase(self):
        for axis in ([0.,0.,1.1],[0.,-1.9,0.]):
            w = np.array(axis)
            n = np.array([-1.,0,0])
            self.assertIsNone(rotation([(0,n)]))
            data = [(i,extrapolate(n,w,i*DT)) for i in range(15)]
            estimate = rotation(data)
            np.testing.assert_allclose(estimate,w,atol=1.e-6)
            np.testing.assert_allclose(extrapolate(n,estimate,2*math.pi/np.linalg.norm(w)),n,atol=1.e-6)

    def test_first_touch_cannot_be_replaced_by_later_success(self):
        log = """CORAL_SCORE 12 0
PATCH_TOUCH 0 0 42.5 0 -1 0 0
PATCH_TOUCH 1 -42.5 0 0 -1 0 0"""
        _,hits,_,_ = events(log)
        self.assertEqual(surface(hits[12],math.pi/7)['marked'],0)
        self.assertEqual(surface([1,-42.5,0.,0.,-1.,0.,0.],math.pi/7)['marked'],1)
        with self.assertRaises(ValueError):
            surface([1,0.,42.5,0.,-1.,0.,0.],math.pi/7)

    def test_synthetic_binocular_patch(self):
        from binocular import Rig
        rig = Rig()
        observer = SurfaceAim()
        odom = SimpleNamespace(tick=5,R=np.eye(3),x=np.zeros(3),pose=(0.,0.),rig=rig)
        track = SimpleNamespace(radius=.4,meta={'observation':[2.12,0.,.02]})
        y,x = np.mgrid[0:256,0:256]
        eyes = np.full((2,256,256),205,np.uint8)
        for frame,side in zip(eyes,(-1,1)):
            cx = 127.5-side*.03*rig.focal/1.6
            frame[(x-cx)**2+(y-127.5)**2<12**2] = 42
        observer.observe(track,odom,eyes)
        np.testing.assert_allclose(track.meta['patch_normal'],[-1.,0.,0.],atol=.02)
        del track.meta['patch_normal']
        eyes[1].fill(205)
        observer.observe(track,odom,eyes)
        self.assertNotIn('patch_normal',track.meta)

    def test_hidden_patch_expires(self):
        tracker = SurfaceAim()
        tracker.samples.append((5,np.array([-1.,0.,0.])))
        tracker.center = np.ones(3)
        tracker.last_center = 95
        tracker.omega = np.array([0.,0.,1.])
        c = SimpleNamespace(goal=None)
        tracker.guide(c,SimpleNamespace(tick=96),None)
        self.assertIsNone(c.goal)

    def test_uncertain_marker_cannot_move_goal(self):
        c = SimpleNamespace(goal=np.ones(3))
        SurfaceAim().guide(c,None,None)
        np.testing.assert_array_equal(c.goal,np.ones(3))
