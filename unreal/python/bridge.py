"""COL1 transport and Gymnasium environment. Only obs contains policy inputs."""
import mmap
import struct
import time
import gymnasium as gym
import numpy as np

SIZE = 131328
NAME = r"Local\Colony1"
U32 = struct.Struct("<I")


class Colony(gym.Env):
    action_space = gym.spaces.Box(-1., 1., (4,), np.float32)
    observation_space = gym.spaces.Dict({
        "eyes": gym.spaces.Box(0, 255, (2, 256, 256), np.uint8),
        "sensors": gym.spaces.Box(-np.inf, np.inf, (15,), np.float32)
    })

    def __init__(self, timeout=10., horizon=400, buffer=None):
        self.mem = buffer if buffer is not None else mmap.mmap(-1, SIZE, tagname=NAME)
        self.timeout, self.horizon = timeout, horizon
        self.last = None
        self.panel = None
        self.sway = 0.
        self.aim = (0.,0.)
        self.eye_pose = None
        self.optics = None

    def read(self, ack=None):
        deadline = time.monotonic() + self.timeout
        while time.monotonic() < deadline:
            if self.last is not None and self.mem[:4] != b"COL1":
                raise ConnectionError("Simulator closed")
            seq = U32.unpack_from(self.mem, 4)[0]
            if (seq and not seq & 1 and self.mem[:4] == b"COL1"
                    and (ack is None or U32.unpack_from(self.mem, 136)[0] == ack)):
                data = self.mem[:]
                if seq == U32.unpack_from(self.mem, 4)[0]:
                    self.frame_ack = U32.unpack_from(data, 136)[0]
                    self.eye_pose = (struct.unpack_from("<2f",data,88)
                                     if data[84:88]==b"EYE1" else None)
                    if self.eye_pose is not None:
                        self.optics = struct.unpack_from("<3f",data,244)
                    distance, hits, _, episode = struct.unpack_from("<fIII", data, 128)
                    return dict(eyes=np.frombuffer(data, np.uint8, offset=256).reshape(2, 256, 256),
                                sensors=np.frombuffer(data, "<f4", 15, 16)), dict(
                        distance=distance, hits=hits, episode=episode, seq=seq,
                        seconds=struct.unpack_from("<d", data, 8)[0])
            time.sleep(.0005)
        raise TimeoutError(f"No COL1 observation for action {ack}. Start Colony with -Lockstep.")

    def exchange(self, action, reset=False, seed=0):
        action = np.asarray(action, dtype=np.float32)
        if not self.action_space.contains(action):
            raise ValueError("Expected four finite motors within [-1, 1]")
        if reset:
            self.sway = 0.
        if not -1. <= self.sway <= 1.:
            raise ValueError("Expected normalized pectoral demand")
        seq = ((U32.unpack_from(self.mem, 96)[0] & ~1) + 2) & 0xffffffff or 2
        U32.pack_into(self.mem, 96, seq - 1)
        struct.pack_into("<4fII", self.mem, 100, *action, int(reset), seed & 0x7fffffff)
        if self.panel is not None:
            self.mem[144:232] = self.panel
        if self.mem[84:88]==b"EYE1":
            if reset:
                self.aim = (0.,0.)
            if self.sway:
                struct.pack_into("<f",self.mem,124,self.sway)
            struct.pack_into("<4s2f",self.mem,232,b"FIN1" if self.sway else b"AIM1",*self.aim)
        U32.pack_into(self.mem, 96, seq)
        result = self.read(seq)
        if self.sway and self.mem[124:128]!=b"FIN2":
            raise RuntimeError("Pectoral command unacknowledged. Rebuild the school worker.")
        return result

    def reset(self, *, seed=None, options=None):
        super().reset(seed=seed)
        self.read()
        self.steps = 0
        if seed is None:
            seed = int(self.np_random.integers(2**31))
        obs, self.last = self.exchange(np.zeros(4), True, seed)
        return obs, self.last.copy()

    def step(self, action):
        if self.last is None:
            raise RuntimeError("Reset before stepping")
        obs, info = self.exchange(action)
        self.steps += 1
        success = info["distance"] <= .6
        reward = (self.last["distance"] - info["distance"]
                  - .2 * (info["hits"] - self.last["hits"]) + 5. * success)
        self.last = info
        return obs, reward, success, self.steps >= self.horizon, info.copy()

    def close(self):
        if isinstance(self.mem, mmap.mmap):
            self.mem.close()
