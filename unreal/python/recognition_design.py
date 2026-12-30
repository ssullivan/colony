"""Disjoint instance indices, reef seeds and unfamiliar families for round two."""
NAMES = ["Branch coral", "Plate coral", "Sea fan", "Boulder", "Rock arch",
         "Tube cluster", "Vent chimneys", "Kelp", "Tire", "Broken trunk"]


def structures():
    for i in range(10, 26):
        split = "train" if i < 20 else "val" if i < 22 else "test"
        for k in [0, 1, 2, 3, 4] + ([5, 8, 9] if split == "test" else [6, 7]):
            yield i, k, split


def poses(split):
    # One frontal reference, edge-on views and steep elevations from both sides.
    shift = {"train": 0, "val": 7, "test": 13}[split]
    for band, distance in enumerate([165, 265]):
        for j, pitch in enumerate([0, 55, -60, 20, 0, -50, 65, -15,
                                   0, 60, -55, 15, 0, -65, 50, -20]):
            yaw = (j*22.5 + (shift if j or band else 0) + band*5) % 360
            yield band, distance, pitch, yaw
