"""Batched Colony v73 locomotion. Position units and time are pond units and ticks."""
from .motion import State, initial, integrate, pressure, step

__all__ = ["State", "initial", "integrate", "pressure", "step"]
