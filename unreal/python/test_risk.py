import unittest
import torch
import numpy as np
from audit_edges import edge_sites,consistent,held_out
from binocular import Rig
from odometry import centers,triangulate
from refine_attention import contexts


class RiskTests(unittest.TestCase):
    def row(self,seed=1,hit=False):
        return dict(seeds=[seed],escape=[0],object_memory=[[0,0,0,0,.9,0,.1]],
                    events=[[False,hit]],eye_pose=[[0,0]],speed=[1.],
                    passage=[dict(clearance=.1)])

    def test_future_contacts_stop_at_reset(self):
        rows = [self.row(),self.row(),self.row(2,True)]
        self.assertEqual([label for _,label in contexts(rows)],[False])

    def test_contact_labels_do_not_change_inputs(self):
        a,b = self.row(),self.row()
        x,negative = next(contexts([a,b]))
        y,positive = next(contexts([a,b,self.row(hit=True)]))
        self.assertFalse(negative)
        self.assertTrue(positive)
        torch.testing.assert_close(x,y)

    def test_edges(self):
        left = torch.zeros(256,256)
        torch.testing.assert_close(edge_sites(left),centers)
        left[:,40:] = 100
        selected = edge_sites(left)
        self.assertEqual(selected.shape,centers.shape)
        self.assertTrue((selected[centers[:,0]==32,0]==39).all())

    def test_reverse_projection(self):
        left = torch.rand((256,256),generator=torch.Generator().manual_seed(42))*255
        eyes = torch.stack((left,left.roll(-5,1)))
        rig = Rig()
        rays,z,_,uv = triangulate(eyes,rig,(0,0))
        self.assertEqual(len(z),49)
        self.assertTrue(consistent(eyes,rig,(0,0),rays,z,uv).all())


    def test_classifier_holds_out_entire_reef(self):
        # With identical site features, only labels on the opposite reef
        # determine the prediction. Reef 1 has all inaccurate matches.
        samples = [(np.zeros((3,6)),np.ones(3),np.full(3,d),np.full(3,i))
                   for i,d in enumerate([1.,4.])]
        self.assertEqual(list(held_out(samples)),[(1.,4.)]*3)
