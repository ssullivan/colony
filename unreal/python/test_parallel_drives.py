import unittest
from types import SimpleNamespace
from unittest.mock import patch
import torch
from body import Body
from drive_response import FrameDrives,prepared_response,responses,native_drive


class ParallelDrives(unittest.TestCase):
    def setUp(self):
        self.pilot = SimpleNamespace(net=Body().eval(),velocity=torch.tensor([.77,0.,0.]))
        self.passage = SimpleNamespace(pilot=self.pilot,thrust=-.23)

    @torch.inference_mode()
    def compare(self):
        frame = FrameDrives(self.pilot,self.passage.thrust)
        self.passage.frame_drives = frame
        for i,commands in enumerate(frame.schedules):
            expected = responses(self.pilot,self.passage.thrust,commands)
            actual = prepared_response(self.passage,commands,i)
            self.assertTrue(torch.equal(actual,expected))

    @unittest.skipUnless(native_drive() is not None,'Build with build-drive.cmd')
    def test_native(self):
        for v in (-.74,0.,.1,.91,1.6):
            self.pilot.velocity[0] = v
            self.compare()

    def test_fallback(self):
        with patch('drive_response.native_drive',return_value=None):
            self.compare()

    @torch.inference_mode()
    def test_stale_state(self):
        job = FrameDrives(self.pilot,self.passage.thrust)
        self.passage.frame_drives = job
        commands = job.schedules[0].clone()
        commands[0].fill_(.4)
        self.assertTrue(torch.equal(prepared_response(self.passage,commands,0),
                                    responses(self.pilot,self.passage.thrust,commands)))
        self.pilot.velocity[0] = -.2
        self.assertTrue(torch.equal(prepared_response(self.passage,job.schedules[1],1),
                                    responses(self.pilot,self.passage.thrust,job.schedules[1])))
        job.job.result()
