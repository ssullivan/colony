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
