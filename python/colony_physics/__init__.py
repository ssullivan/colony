"""Batched Colony v80 locomotion. Position units and time are pond units and ticks."""
from .motion import State, initial, integrate, pressure, step

__all__ = ["State", "initial", "integrate", "pressure", "step"]
