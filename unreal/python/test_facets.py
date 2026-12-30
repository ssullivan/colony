import math
import unittest
import numpy as np
import torch
from autonomous.facet_control import approach_speed, proposal, stereo_radius
from autonomous.facet_memory import FaceTrack
from autonomous.facets import FacetReader
from autonomous.paint import RADIUS
from autonomous.policy import DT


class TestFacets(unittest.TestCase):
    def test_cylinder_lead_only_on_lateral_crossings(self):
        from autonomous.facet_control import cylinder_lead
        line = torch.linspace(-.5,.5,7)
        offsets = torch.stack((line*0,line))
        self.assertEqual(cylinder_lead(None,.5),0.)
        self.assertEqual(cylinder_lead((offsets,),1.4),0.)
        self.assertEqual(cylinder_lead((offsets.flip(0),),.5),0.)
        self.assertEqual(cylinder_lead((offsets*.01,),.5),0.)
        self.assertAlmostEqual(cylinder_lead((offsets,),1.1),.06)
        self.assertAlmostEqual(cylinder_lead((offsets,),.5),.12)

    def test_mixed_default_and_fallbacks(self):
        from unittest.mock import patch
        from autonomous import solid_trial
        with patch.object(solid_trial,'DEFAULT_READER') as faces, patch.object(solid_trial,'POLAR_READER') as ring:
            faces.is_file.return_value = ring.is_file.return_value = True
            self.assertEqual(solid_trial.controller(),'trim')
            self.assertEqual(solid_trial.controller('spikes'),'spikes')
            ring.is_file.return_value = False
            self.assertEqual(solid_trial.controller(),'spikes')
            faces.is_file.return_value = False
            self.assertEqual(solid_trial.controller(),'routed')

    def test_bridge_requires_consistent_slow_motion(self):
        memory = FaceTrack()
        t = np.array([0.,.3,.6,.9,1.2,1.7,1.9])
        phi = .3*t-.4
        self.assertEqual(len(memory.arcs(t,phi)),2)
        memory.bridge = True
        self.assertEqual(len(memory.arcs(t,phi)),1)
        self.assertEqual(len(memory.arcs(t,phi*3)),2)
        jump = phi.copy()
        jump[-2:] -= .8
        self.assertEqual(len(memory.arcs(t,jump)),2)
        t[-2:] += 1.
        self.assertEqual(len(memory.arcs(t,phi)),2)

    def test_finish_selection(self):
        from autonomous.facet_control import finish_modes
        self.assertEqual(finish_modes(1,2.),(True,True))
        self.assertEqual(finish_modes(1,.6),(False,True))
        self.assertEqual(finish_modes(2,.6),(True,False))
        self.assertEqual(finish_modes(3,2.),(True,False))
        self.assertEqual(finish_modes(4,2.),(False,True))

    def test_sector_reader_wrap_and_blank(self):
        from autonomous.polar_reader import PolarReader
        with torch.random.fork_rng(), torch.no_grad():
            torch.manual_seed(102)
            model = PolarReader().eval()
            image = torch.rand(2,32,32)*255.
            logits = model(image)
            turned = torch.rot90(image,1,(-2,-1))
            torch.testing.assert_close(model(turned),logits.roll(16,1),atol=2e-5,rtol=1e-4)
            xy = model.direction(image)
            torch.testing.assert_close(model.direction(turned),torch.stack((-xy[:,1],xy[:,0]),1),
                                       atol=2e-5,rtol=1e-4)
            blank = model.direction(torch.full_like(image,128.))
            self.assertTrue((blank.norm(dim=1)<1e-5).all())

    def test_repeated_panel_keeps_original_targets(self):
        from autonomous.solid_trial import select_tasks
        periods = [1.9,4.4,11.7,24.3]
        full = select_tasks(681302,periods)
        subset = select_tasks(681302,periods,['spiky','octahedron'],[4.4,11.7])
        self.assertEqual(subset,[full[i] for i in (7,9,13,15)])
        self.assertEqual([t['seed'] for t in subset],[809754848,1321459936,640109746,1151814834])
        with self.assertRaises(ValueError):
            select_tasks(681302,periods,period_filter=[9.9])

    def test_stereo(self):
        left = np.full((256,256),170.,dtype=np.float32)
        self.assertIsNone(proposal(left))
        self.assertIsNone(stereo_radius(np.stack([left,left]),(127,127,16),.06))
        left[110:144,110:144] = 70
        box = proposal(left)
        np.testing.assert_allclose(box[:2],[126.5,126.5],atol=1)
        right = np.roll(left,-2,axis=1)
        self.assertAlmostEqual(stereo_radius(np.stack([left,right]),box,.06),2*RADIUS/.06,places=3)

    def test_reader(self):
        result = FacetReader().eval()(torch.zeros(3,1,32,32))
        self.assertEqual([tuple(t.shape) for t in result],[(3,6),(3,3),(3,1),(3,3)])

    def test_occlusion_does_not_create_sightings(self):
        memory = FaceTrack()
        for i in range(16):
            theta = (i-8)*DT
            memory.advance(np.array([-math.cos(theta),math.sin(theta),0.]))
        before = memory.tick, memory.last, len(memory.history), memory.rate, memory.sigma()
        for _ in range(160):
            memory.advance(None)
        self.assertEqual(memory.tick,before[0]+160)
        self.assertEqual((memory.last,len(memory.history),memory.rate),before[1:4])
        self.assertGreater(memory.sigma(),before[4])
        np.testing.assert_allclose(memory.phase,[math.cos(theta+8),math.sin(theta+8)],atol=1.e-5)

    def test_finish_reserves_travel_for_acceleration(self):
        eta,lag,closing = 1.9,.28,.7
        d = 1.7
        speed = approach_speed(d,eta,closing,lag,0.)
        t = eta-.65
        end_speed = speed+(closing-speed)*math.exp(-t/lag)
        ramp = speed*t+(closing-speed)*lag*(1-math.exp(-t/lag))
        finish = 1.32*.65+(end_speed-1.32)*lag*(1-math.exp(-.65/lag))
        self.assertAlmostEqual(ramp+finish,d)
        self.assertLess(speed,1.32)

    def test_repeated_sightings(self):
        for period in (1.6,6.,12.5,25.5):
            for sign in (-1,1):
                self.check_period(period,sign)

    def check_period(self,period,sign):
        memory = FaceTrack()
        direction = sign*np.array([-.6,.8])
        for tick in range(round(1.9*period/DT)):
            theta = math.tau*(tick*DT/period-.3)
            n = np.r_[-math.cos(theta),direction*math.sin(theta)]
            memory.advance(n if n[0]<-.78 else None)
        with self.subTest(period=period):
            self.assertAlmostEqual(memory.rate,math.tau/period,places=5)
            np.testing.assert_allclose(memory.axis,direction,atol=1.e-6)
            np.testing.assert_allclose(memory.phase,[math.cos(theta),math.sin(theta)],atol=1.e-6)
