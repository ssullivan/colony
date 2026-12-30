"""Fast checks without Unreal or local training artifacts."""
import math
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import numpy as np
import torch

from autonomous.general_control import PhaseMemory
from autonomous.general_report import blockers, compare
from autonomous.rotation_split import AXES, BANDS, build, excluded, sample_periods, verify
from autonomous.sequences import family
from autonomous.train_general import broad, crossing, expand
from autonomous.timing import Arrival
from rotation_panel import check_motion, tilt


class Generalization(unittest.TestCase):
    def setUp(self):
        torch.manual_seed(913)
        torch.set_num_threads(1)

    def test_reserved_bins_after_rounding(self):
        periods = sample_periods(16000)
        self.assertTrue(bool(((2<=periods)&(periods<=10)).all()))
        bins = set((periods*10).round().int().flatten().tolist())
        self.assertFalse(bins & excluded())
        self.assertGreater(len(bins),50)
        self.assertTrue({20,30,40,60,100}.issubset(bins))

    def test_splits_and_pairs(self):
        with TemporaryDirectory() as tmp:
            used = set()
            for split in BANDS:
                tasks = build(401,split,8,['interpolation','extrapolation','regression','change'],AXES,Path(tmp))
                for i in range(0,len(tasks),4):
                    group = tasks[i:i+4]
                    first = group[0]
                    f = family(first['seed'])
                    self.assertNotIn(f,used)
                    used.add(f)
                    self.assertEqual([t['mode'] for t in group],AXES)
                    for t in group:
                        self.assertEqual(t['spin'],first['spin'])
                        self.assertEqual(t['seed'],first['seed'])
                        self.assertEqual(t['water'],first['water'])
                    if first['group'] in BANDS[split]:
                        self.assertIn(round(first['spin'][0]*10),excluded())
            with self.assertRaises(ValueError):
                build(1,'dev',1,['regression'],AXES*2,Path(tmp))
            path=Path(tmp)/'manifest'
            path.write_text('{}')
            with self.assertRaises(ValueError):
                verify(path,'changed')

    def test_signed_rotation_across_occlusion(self):
        for period in (1.8,3.6,7.8,11.):
            rate=math.tau/period
            for sign in (-1,1):
                m=PhaseMemory()
                self.assertIsNone(m.advance(None))
                for tick in range(9):
                    theta = rate*(tick-4)*.05
                    estimate = m.advance(np.array([-math.cos(theta),sign*math.sin(theta),0.]))
                self.assertAlmostEqual(m.rate,rate,places=5)
                for _ in range(80):
                    estimate=m.advance(None)
                self.assertAlmostEqual(estimate[4],math.cos(theta+rate*5),places=5)
                confidence=m.confidence
                self.assertGreater(confidence,0)
                for _ in range(79):
                    m.advance(None)
                self.assertIsNone(m.advance(None))
                self.assertEqual(m.confidence,0)
                self.assertIsNone(PhaseMemory().rate)

    def test_diagonal_and_reversal(self):
        for seed in (0,4):
            times=np.arange(1,171)*.05
            p=np.tile([700.,80.,505.],(len(times),1))
            delta=45*np.sin(2*np.pi*times/5.2)/np.sqrt(2)
            p[:,1]+=delta
            p[:,2]+=(-delta if seed&4 else delta)
            phase=math.tau*times/3.5
            a=math.radians(tilt(seed))
            n=np.stack([-np.cos(phase),-np.cos(a)*np.sin(phase),np.sin(a)*np.sin(phase)],1)
            check_motion(seed,'varSpinD',0,p,n,[3.5,3.5,2.5])
            with self.assertRaises(AssertionError):
                check_motion(seed,'varSpinD',0,p+1,n,[3.5,3.5,2.5])

    def test_drive_shapes_and_rollback(self):
        base=Arrival(stabilized=True).drive
        before={k:v.clone() for k,v in base.state_dict().items()}
        net=expand(base)
        x,y,ok=crossing(64)
        self.assertTrue(bool(ok.any()))
        self.assertTrue(bool(torch.isfinite(x).all()))
        self.assertEqual(x.shape,(64,53))
        self.assertTrue(bool(((y>=.16)&(y<=1.32)).all()))
        torch.testing.assert_close(base(x[:,:32]),net(x))
        self.assertEqual(broad(16)[0].shape,(16,32))
        for k,v in base.state_dict().items():
            torch.testing.assert_close(v,before[k],rtol=0,atol=0)

    def test_clustered_pairs(self):
        rows=[dict(family=f,mode=m,period=3.6,arm=a,hit=int(a=='candidate' and f==0))
              for f in range(2) for m in AXES for a in ['baseline','candidate']]
        p=compare(rows,'candidate')
        self.assertEqual(p['families'],2)
        self.assertEqual(p['difference'],.5)
        for broken in [rows[:-1],rows+[rows[0]]]:
            with self.assertRaises(ValueError):
                compare(broken,'candidate')
        self.assertTrue(blockers('candidate',{},dict(split='dev',repeats=1),
                                 {'candidate':dict(p95_ms=10)},False))


if __name__=='__main__':
    unittest.main()
