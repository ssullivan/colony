"""One movement request, shared by the planner, student and emergency reflex."""
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Request:
    """Desired movement in body coordinates, before the pilot computes motor forces."""

    pitch_rad_s: float
    yaw_rad_s: float
    speed_mps: float
    glide: bool = False

    @classmethod
    def from_world(cls, row):
        # Older heading-only checkpoints always swam at cruise speed.
        pitch, yaw, *drive = row.tolist()
        return cls(pitch, yaw, drive[0] if drive else 1.6,
                   len(drive) == 2 and bool(drive[1]))

    @classmethod
    def from_escape(cls, override):
        speed, pitch, yaw = override
        return cls(pitch, yaw, speed)

    def pilot_command(self):
        # The pilot accepts speed first and a roll rate (held level for now).
        # Pass glide separately. A fish with its tail off keeps coasting, but
        # a zero speed request can actively brake by applying reverse thrust.
        return [self.speed_mps, 0., self.pitch_rad_s, self.yaw_rad_s]

    def record(self):
        return dict(pitch_rad_s=self.pitch_rad_s, yaw_rad_s=self.yaw_rad_s,
                    speed_mps=self.speed_mps, glide=self.glide)
