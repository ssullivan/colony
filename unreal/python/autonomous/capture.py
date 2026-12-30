"""Record extra training inputs in RAM. Write only after the last motor command."""
import numpy as np


def encode_observation(world, eyes, sensors, embedding):
    # The first 19 fields are body readings and the current and older eye
    # poses. The teacher appends a compensated target track. Omitting it here
    # gives the student exactly the same evidence when the tracker is absent.
    return world.encode(eyes[None], sensors[None, :19], embedding)[0]


class Lesson:
    def __init__(self, limit, horizon):
        self.count = 0
        self.encoded = np.empty((limit, 64), np.float32)
        self.poses = np.empty((limit, 4), np.float32)
        self.seconds = np.empty(limit + 1, np.float64)
        self.preview = np.zeros((limit, horizon, 2), np.float32)
        self.has_preview = np.zeros(limit, bool)

    def record(self, world, eyes, sensors, embedding, preview, seconds, encoded=None):
        i = self.count
        # Save exactly what the actor saw. A teacher-only collection has
        # no student, so only that path needs to compute the encoding here.
        if encoded is None:
            encoded = encode_observation(world, eyes, sensors, embedding)
        self.encoded[i] = encoded.numpy()
        self.poses[i] = sensors[15:19].numpy()
        self.seconds[i] = seconds
        if preview is not None:
            self.preview[i] = preview.numpy()
            self.has_preview[i] = True
        self.count += 1

    def save(self, trace, obs, env, seconds):
        # Each next observation is the following row of the stereo recording.
        # The final step has no following decision, so save its response here
        # instead of duplicating the last pre-contact image as a fake response.
        n = self.count
        self.seconds[n] = seconds
        np.savez(trace.with_suffix('.lesson.npz'), encoded=self.encoded[:n],
                 poses=self.poses[:n], seconds=self.seconds[:n+1],
                 preview=self.preview[:n], has_preview=self.has_preview[:n],
                 final_eyes=obs['eyes'], final_sensors=obs['sensors'],
                 final_pose=env.eye_pose, final_ack=env.frame_ack)
