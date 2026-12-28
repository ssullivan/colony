# Colony Python

From the project root on Windows with Python 3.13, create the environment once in PowerShell.

~~~powershell
New-Item -ItemType Directory -Force python\.tmp
$env:TEMP=$env:TMP="$PWD\python\.tmp"
$env:PIP_CACHE_DIR="$PWD\python\.cache"
python -m venv .venv
.venv\Scripts\python -m pip install -r python\requirements.txt
.venv\Scripts\python python\test_bridge.py
~~~

The default Windows wheel runs on CPU. With a compatible CUDA build of PyTorch the CLI chooses CUDA automatically. Start one simulator with -Lockstep before using one client.

~~~powershell
.venv\Scripts\python python\run.py benchmark --steps 100 --save-eyes python\runsample.g8
.venv\Scripts\python python\run.py train --steps 2048 --config python\gru.json
.venv\Scripts\tensorboard --logdir python\runs
~~~

Replace gru.json with mlp.json for the feedforward control. Supply --resume PATH to latest.pt with the matching configuration for train or evaluate. This restores weights, optimizer and step counter. A new episode and random stream start on each invocation. Training seeds start at 42 and evaluation seeds at 1000042. Override with --seed. Use --blind left or right to zero one network input. Saved stereo frames remain raw, left then right, top to bottom. Benchmark uses deterministic mean actions and includes reset overhead between episodes. The first inference is included. Step timing includes the entire simulator round trip.

## COL1 transport

One Windows mapping named Local\Colony1 holds 131328 bytes. All fields are little endian. One producer per channel increments the aligned sequence counter to odd before writing, then publishes the next nonzero even value. Readers reject changes across a copy. This implementation assumes x64 Windows ordering. Avoid simultaneous clients.

| Byte | Type | Meaning |
|---|---|---|
|0|4 bytes|COL1|
|4|u32|observation sequence|
|8|f64|simulation seconds|
|16|15 f32|depth, temperature, acceleration xyz, angular rate xyz, magnetic xyz, actual motors|
|96|u32|action sequence|
|100|4 f32|thrust, roll, pitch, yaw in [-1,1]|
|116|2 u32|reset request and seed|
|128|f32 + 3 u32|privileged distance in meters, collisions, acknowledged action sequence, episode|
|256|131072 u8|stereo-g8-256-v1|

Only eyes and sensors enter Brain. Reward uses progress in meters minus 0.2 per collision, with a bonus of 5 within 0.6 m. Episodes truncate after 400 actions. This is an initial proximity task. A fixed target permits open-loop shortcuts. Success alone does not demonstrate recognition. Test randomized targets and matched vision ablations before drawing conclusions.

PPO trains on up to 64 contiguous transitions per update with three optimization epochs, carrying GRU state across rollout boundaries and clearing it on reset. The tests exercise local protocol handling and optimization on synthetic data. They require no running Unreal process.
