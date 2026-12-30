# Phase 1 — learn from the planner

The existing fish supplies examples. The student observes the same scene, remembers earlier observations, and tries to reproduce the teacher's next movement. Its second output estimates the probability of a successful painted first contact **under the teacher's behavior**. This is supervised learning. The weights do not change during a live swim.

## Reproduce the first training run

The [results](../../PHASE1_RESULTS.md) link to the actual data, checkpoints and measurements in this workspace. Starting from the project root, reuse the existing recordings to train again with fresh output names.

~~~powershell
Push-Location python
..\.venv\Scripts\python.exe -m autonomous.sequences ..\Local\lessons-copy ..\Local\phase1-moving-1 ..\Local\phase1-spin-1
..\.venv\Scripts\python.exe -m autonomous.imitation ..\Local\lessons-copy runs\student-copy
Pop-Location
~~~

For new data, choose unused scenario seeds and new output directories. Keep the fixed-center and moving runs separate until building the dataset. The following examples require the same worker and frozen checkpoints as [rotate.cmd](../../rotate.cmd).

~~~powershell
.\rotate.cmd Local\fresh-moving --first 27840131 --repeats 6 --rotation-panel oscillating --controller teacher --experience
.\rotate.cmd Local\fresh-spin --first 27840203 --repeats 2 --controller teacher --experience
~~~

The collector stops at the first physical impact. A timeout remains in the dataset. When building the cache, [sequences.py](sequences.py) checks worker records, the experiment fingerprint, optical settings, exposure order and the final response. It rejects older recordings that lack the extra fields. Each family of related seeds stays in one split. Prior experiments and reserved schedules in Local are excluded. Use the original cached splits for comparisons after running more experiments.

## What happens at one tick

1. [capture.py](capture.py) reuses the frozen visual features. World.encode combines these features with body measurements and measured eye poses. We omit the seven fields containing the teacher's target track. The output has 64 values.
2. [policy.py](policy.py) builds a 94-value observation. It includes those 64 values, 15 body readings, four eye pose values, remaining time, one task cue, the last applied movement including glide, four previous motor commands and the previous fin command. At reset all nine command fields are zero. Time counts down from the configured deadline. Counting down from the eventual contact would give away the future.
3. A gated recurrent unit (GRU) updates 128 memory values. Each swim starts with empty memory. The actor predicts adjustments to pitch and yaw, a desired speed and a separate glide choice. The critic estimates success. Neither sees the current teacher decision.
4. The teacher may order a turn and then be overruled by the emergency reflex. In that case the action is excluded from imitation. The outcome still trains the critic. On the next tick, the student sees the request that actually reached the pilot and the commands the pilot sent.
5. After the swim, the independent scorer assigns one reward for a painted first contact and zero for a miss or timeout. Every step has the same undiscounted return because only the last step can earn a reward. This lets a successful long wait count as much as a quick success.

## Files and performance

The recorder buffers small arrays in memory, reuses the existing raw-eye recording and writes a companion .lesson.npz once per swim. For transition i, the next exposure is row i+1. The final observation lives in the companion file. The cache retains measured motor responses, preview, override phase and labels for analysis. The network receives only the explicit input tensor x. Raw stereo images stay beside the recordings for future encoder training.

[imitation.py](imitation.py) trains on padded whole swims using one CPU thread. It fits normalization on training frames alone. It weights substantial speed changes and rare glides during training and gives each episode equal influence on the critic. The memoryless comparison has the same inputs and output heads, with the GRU removed. It still knows the immediately preceding command. Development error selects a checkpoint before either network sees test data. The test metrics use unweighted decisions.

Run the trained actor as a **shadow** before granting control. Use an unused scenario block for a new experiment.

~~~powershell
.\rotate.cmd Local\fresh-shadow --first 27840241 --repeats 1 --controller shadow --student-weights python/runs/phase1-1/recurrent.pt --experience
Push-Location python
..\.venv\Scripts\python.exe -m autonomous.check_shadow ..\Local\fresh-shadow runs\phase1-1\recurrent.pt
Pop-Location
~~~

The check recomputes every online action and probability in a batch. A difference in glide or a numerical error over 0.00001 fails the check. The field probe_p95_ms in benchmark.json measures the shadow inference path, including the frozen fusion step, with the teacher's visual features already available. The separate control time includes the teacher and other live work.

Using `--controller student --student-weights PATH` gives the student control in the simulator. This is an experiment. Its eyes stay centered, the teacher stops steering, and the next observation now depends on the student's own decisions. Expect errors to accumulate. Omitting both options preserves the normal fish.

Run the focused tests from the project root.

~~~powershell
.\.venv\Scripts\python.exe -m unittest discover -s python -p test_imitation.py
~~~
