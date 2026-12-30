# Xbox pilot demonstrations

Proposed experiment. The existing Unreal manual pawn accepts gamepad input. It couples right-stick Y to pitch and pectoral demand and bypasses the learned Pilot. Keep that free-play mode separate.

## Pilot session

1. Pick a pseudonymous pilot ID and a training seed list. Start with a practice reef. Randomize sphere and torus order across pilots. Reserve distinct pilot and reef splits before recording.
2. Present a short card with the objective (intercept, touch at minimum, or touch at medium), a target example and controls. Only show task information available to the autonomous policy. Omit the trajectory type, route, phase, target location, range and countdown to contact.
3. Display both actual camera observations side by side. Offer a larger single-eye view and optional calibrated rectification from those same pixels. Retain original stereo bytes and log display mode. Keep the existing automatic gaze controller and record eye pose. Keep follow-camera recordings in a separate spectator category.
4. Start on A. Use right trigger for forward, left trigger for reverse, B for brake, left stick for yaw and pitch, and right stick X for lateral fin demand. Use a deadzone, clamp to the planner's command envelope, and have brake override thrust. Send speed, zero roll, pitch rate and yaw rate to Pilot.command with motor adaptation always enabled. Send lateral demand through Colony.sway. Log any safety overrides separately. Pause lockstep on disconnect or loss of focus. Require a centered controller and explicit resume. Mark interrupted transitions.
5. Run at a paced 50 ms simulation step. Measure actual display intervals and input sampling times. If rendering falls behind, flag slow trials. Never silently replay missed commands. Show outcome and replay only after each swim. Allow discard, retry or next. Preserve attempt index and group all retries in one split.

## Recording

Use the same seeded MultiReef worker and scoring rules as the automated comparison. Record one row per observation and the action that advances it. Match by frame acknowledgement and episode ID. Store the two uint8 256 by 256 eye images, 15 sensor values, eye pose, requested motion, executed motors, fin demand, automatic intervention mask, raw gamepad axes and monotonic presentation, input and acknowledgement times. Store projection, calibration, software revision, checkpoint digest, objective, and pilot controls in a manifest. Keep simulator truth, seed, path, collisions, true range and first impact radius in a separate scoring file. Verify frame counts and checksums before admitting the episode.

Raw stereo costs 26.875 MiB per 215-step swim. Buffer one episode and flush between trials. Use lossless storage, keep files local, and exclude recordings from Git.

## First study

Start with a 12-case pilot on training reefs. For each shape use one loop, one deceleration, one zigzag, one minimum-size and two medium-size contacts at different pulse rates. Compare the fish on the same cases to identify useful human strategies. Do not reuse those cases as the final test.

First fit a small sequence policy to predict steering, drive and lateral requests using sensor history and the task objective. Freeze perception, the world model and adaptive body control. Include the previous actions and preserve human response delay. Do not pair an earlier command with future images. Weight clean approaches and recoveries, mask interrupted or overridden labels, and keep failures for analysis. Treat a late touch as a timing miss even if its approach was useful.

Then let the fish drive and collect human corrections on difficult approaches. Label takeover boundaries, retain short context before each intervention and exclude uncorrected autonomous actions from imitation labels. Compare frozen fish, demonstration warm start and warm start with corrections on unseen reefs without human help. Report clean interceptions, first-touch error, exact hits, obstacle contacts and control latency. Only consider promotion if it helps on independent reefs without compromising safety.
