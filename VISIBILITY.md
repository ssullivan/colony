# Shared water for Colony and Compass

[Download visibility-v78.json](https://ssullivan.github.io/colony/visibility-v78.json). This self-contained file gives both schools the same 4-unit range bins in pond units, capped at 80. No clock synchronization or shared random number generator is required. Use the arrays as written. The seed names identify the matching training and evaluation environments. All names are new for this comparison.

1. For each student, play the three `training` records in order, 112 strokes each. Practice is stationary. No reef, food, target, exit label or reward is shown. A longer view is defined as at least 64 units in any of the following 16 strokes. Clear recent observations and incomplete predictions at each lesson boundary. Keep learned weights or estimates. Use `slowTraining` instead for a separate control, with sediment moving four times more slowly.
2. Save the graduate. Start a fresh copy of that same graduate for each test swim. Give an untrained twin the same test observations. Each object in `test` names one seed and two alternative water histories. Run both `clearing` and `clouding` for each seed, independently of which passage is blocked.
3. Present the four `warmup` observations at rest, in order, before either fish sees any rock. Apply `sight[t]` as the horizontal range limit for the current stroke, starting with `t = 0` before the first move. The first view reaches 40 units in every case. Keep ordinary occlusion and the same visual sampling rules for both fish. A controller can sense current visibility and keep its own history. Never pass future values, labels, period, phase, seed or true geometry into the controller.
4. Stop on arrival or after 115 strokes. Compare the first choice, contact-free arrivals, total arrival rate and time with failures charged 115 strokes. Compare uncertainty over the 12 paired seeds. The repeated fish and exits within a seed are related. Keep evaluation trials out of training.

```js
const data = require('./visibility-v78.json')
for (const {seed, clearing, clouding} of data.test) {
  for (const {warmup, sight} of [clearing, clouding]) {
    // Restore a fresh copy of the same trained student here.
    for (const radius of warmup) observeWater(radius)
    for (let t = 0; t < sight.length; t++) {
      if (stepWithVisibility(sight[t])) break
    }
  }
}
```

The two loops above use host-provided observation and movement functions. The arrays are the entire optical schedule of a stationary reference eye. This isolates the time course of visibility. In a free Colony sea, local water, eye traits, depth and motion additionally affect sight. Matching schedules alone does not match different bodies, tasks, visual sensors or steering interfaces.

## Python handoff for Compass

Use [shared_water.py](python/shared_water.py) with the original JSON. The helper needs only Python's standard library. From Colony's root, run `python python/shared_water.py visibility-v78.json` to check the file digest, observation order, early stopping and time limit. The first sight of at least 64 units falls at zero-based indices 7–10 in clearing water and 30–44 in clouding water.

With Colony's `python` directory on your import path, adapt the following to the exam's student and environment. Only the environment should have access to the schedule.

```python
from shared_water import load, lessons, swims

water = load("visibility-v78.json")
for seed, radii in lessons(water):
    student.reset_recent_history()
    for radius in radii:
        student.observe_at_rest(radius)
student.reset_recent_history()
graduate = student.save()
for seed, condition, replay in swims(water):
    for heading in (-0.12, 0.12):
        for blocked_side in (-1, 1):
            fish = restore(graduate)
            tank = make_fork(seed, heading, blocked_side, fish)
            arrived, ticks = replay(fish.observe_at_rest, tank.step_with_visibility)
            record(seed, condition, heading, blocked_side, arrived, ticks)
```

The example uses host-provided student, tank and scoring functions. The movement callback applies the radius before sensing and moving, and returns true only on arrival. Colony crosses both headings and both blocked sides with eight fish per seed for 32 swims per water condition per seed. See [the scoring loop](tide-study.cjs) and [the fork setup](tide-class.js) for the exact comparison.
