# Colony game proposal · Teach a fish to intercept

**Deferred proposal**
Saved for future consideration. Gameplay and human demonstration collection are outside the current fish training work.

**Give players a fish to coach.** First, steer it through three short challenges. Then let it steer while you decide exactly when to launch, glide or brake. After training, watch it try a fresh reef unaided. The payoff is seeing it pull off a maneuver that used to beat it. Show before-and-after runs from real checkpoints.

## First playable version

| Round | What makes it fun | What the recording can teach |
| --- | --- | --- |
| Cut the corner | A glowing sphere loops past you. Can you reach it on the next pass? Try a faster rematch. | Leading a target and choosing a launch time |
| Coast in | The target changes speed. Catch it with the least tail effort. Let go early and feel the water carry you. | Glide, brake and reverse timing |
| Hit the spot | A sphere spins in place. Touch its dark patch on your first impact. Try both directions and a faster rotation on a different axis. | Predicting when a hidden feature will reappear |

A swim lasts up to 215 decisions, or 10.75 simulated seconds. Award a star for a valid hit, another for avoiding obstacles on that hit and a third for finishing cleanly under a case-specific effort budget. Estimate effort from squared executed motor and fin commands over time. A miss earns no efficiency bonus. Reuse the [physical scorer](python/propulsion_report.py) and [pulse rules](python/score_tracker.py). Only the first target impact counts.

Replay the final two seconds in slow motion beside the fish's attempt. Show both paths, thrust and actual impact points. Give precise feedback like “You touched 18° outside the patch.” Offer a retry or fresh challenge. Unlock cosmetic scale patterns, toruses, coral passages, pulsing spheres and changing currents. Keep physics identical for everyone.

## Controls that produce useful examples

Follow the [pilot plan](HUMAN_PILOT_PLAN.md) and [glide rules](GLIDE_PLAN.md). A starts, left stick turns and changes depth, right stick X moves sideways. Partial RT requests economy speed, full RT maximum effort, LT reverse and B brake. Brake takes priority. Releasing both triggers glides with zero tail command. Use trigger hysteresis to prevent accidental mode changes.

Offer **full pilot** and **shared control**. Shared control lets the fish steer while the player controls only propulsion. These examples are especially useful for the first experiment because the fish can reproduce its own steering. Keep full-pilot demonstrations separate for future joint steering and drive training.

Route both through [Pilot.command](python/pilot.py) with mandatory adaptation, automatic gaze, balance and collision safeguards. The [free-play pawn](Source/Colony/Swimmer.cpp) couples pitch and lateral movement and bypasses the learned pilot. Display the actual monochrome eyes, optionally enlarging one. Save ghosts, range, future paths and timing cues for replay. Tag retries separately because players may remember hidden information.

## Two ways to keep playing

- **Rescue your fish.** Hold RB to take over a failing approach. Release to return control. Reward a clean finish even when the fish needs no help. Keep earlier sensor history and label who controlled each channel. [DAgger](https://proceedings.mlr.press/v15/ross11a.html) addresses the gap between expert routes and states the learner actually visits. [HG-DAgger](https://arxiv.org/abs/1810.02890) lets humans decide when to intervene.
- **Judge two finishes.** Show two anonymous clips in random order with matched contact and safety outcomes. Choose the smoother approach, tie or skip. A separate [preference model](https://arxiv.org/abs/1706.03741) could rank style while physical scoring retains priority. [CMU's Phetch](https://www.cs.cmu.edu/news/2006/macarthur-foundation-genius-grant-recipientluis-von-ahn-develops-game-purposeimage-scavenger) offers a precedent for making useful annotations a natural part of play.

## Test whether the game teaches the fish

1. **Record with permission.** Offer identical play with recording off. Use random local pilot IDs, allow deletion and require separate consent for uploads. Save only in-game data. Keep recordings out of Git.
2. **Keep timing intact.** Pair stereo frames, gaze and 15 sensors with gamepad inputs, requested actions, executed motors, fins and overrides. Log frame IDs, presentation, input and acknowledgement times. Pace lockstep at 50 ms per step. Flag stalls and pause on disconnect. [Action delay affects game performance](https://arxiv.org/abs/1810.07286). Never label earlier commands with future images. Keep seeds, simulator truth and outcomes in a separate audit file.
3. **Train a small drive selector.** Freeze vision, world model, steering and body. Rank the five drive choices using sensor history, prior actions and objective. Learn from successful first attempts in shared control, then test adding human rescues. Mask autonomous, interrupted and overridden actions. Retain misses for outcome analysis. Balance pilots and tasks.
4. **Measure play and learning separately.** Start with 12 swims per volunteer, four per round, plus optional retries. Track voluntary replays, frustration and usable examples per minute. Reserve independent pilots, reefs and motion variants before collection. Keep all retries together. Compare the frozen fish, demonstrations alone and demonstrations plus rescues on the same 30 unseen reefs without help. Match training budgets. Report paired uncertainty by reef, clean hits, patch and pulse accuracy, collisions, p95 control time against 80 ms and steps to the same hit rate. [MineRL](https://arxiv.org/abs/1904.10079) used a fixed interaction budget to study learning from gameplay.

Build the three rounds, controller input, local recorder and replay first. Test whether people voluntarily play again before investing in multiplayer or voting.
