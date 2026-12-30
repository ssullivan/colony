# Checking an intercept at the original meeting time

Keep the existing nine-second controller as the experimental reference. The same-time rule made the fish more likely to follow through on a delayed launch, but physical contacts fell from 17 to 15 in 36 new paired open-water cases. It gained cases 15 and 36 and lost 17, 20, 22 and 28. The 13 shared contacts had a median timing difference of zero. With only six changed outcomes this is weak evidence about general performance. No default or checkpoint changed.

| Physical contact or timing | Original | Same meeting time |
|---|---:|---:|
| Ordinary looping spheres | 9/12 | 8/12 |
| 1.6x looping spheres | 4/12 | 5/12 |
| 1.6x accelerating spheres | 1/6 | 0/6 |
| 1.6x accelerating toruses | 3/6 | 2/6 |
| All faster targets | 8/24 | 7/24 |
| All looping spheres | 13/24 | 13/24 |
| Control p95 | 61.03 ms | 60.62 ms |
| Ticks over 80 ms | 15/7,426 | 11/7,474 |

All 72 swims completed. Each pair shared a target path. The observed mean speeds were 0.82 m/s on ordinary loops and 1.32 m/s on fast loops. The accelerating targets averaged 0.34 m/s at the start and 2.27 m/s at the end. The two arms had no obstacle contacts in open water. These trials provide no new evidence about coral avoidance. The full suite passed 281 tests.

## From decision to thrust

| Delay measure | Original | Same meeting time |
|---|---:|---:|
| Scheduled launch active at its deadline | 52/93 | 63/92 |
| Cancelled for forecast or aim shift | 37 | 28 |
| Lost track | 4 | 1 |
| Wait with brake command and launch thrust | 1/3 | 3/5 |
| Glide with passive command and launch thrust | 50/90 | 58/87 |
| Entire delay executed with launch thrust | 22/93 | 22/92 |

Launch thrust requires at least one requested motor action actually selected, an active launch at the scheduled tick, and forward thrust above 0.1 within four ticks from launch. The last row requires the requested action on every delay tick. Extra launches did not increase the number of uninterrupted sequences. In case 3 the new controller selected brake for all 16 ticks from 4.25 s, drifted 14 cm in 0.80 s, launched at 5.05 s and made contact at 9.95 s. Both fish caught that sphere. This is a short wait and does not establish that waiting caused the catch.

The first difference in each of the six changed results involved a glide. In case 15 the new rule canceled at 3.00 s after a 1.15 m change at the original meeting time. The two chosen aims differed by just 55 cm. The new fish caught the fast sphere at 9.10 s. In case 20 the new rule initially kept a glide at 5.50 s on forecasts differing by 8 cm. Both were wrong by over 80 cm at the planned meeting. The glide was canceled later and the fish missed the accelerating sphere.

On the revised fish's recorded paths, the new check initially preserved 15 delays that the old check would have dropped. Eight made it to launch and seven were canceled later. Ten had measurements through the planned meeting before first contact or timeout. Only three of those ten original forecasts were within 80 cm of the target. Median center error fell from 1.15 m at scheduling to 0.57 m at the first disagreement, while the median fish-to-original-aim distance was 1.14 m at meeting. The small subset excludes early contacts and cannot establish causality. The next experiment should test updating the steering aim with the latest forecast and checking remaining travel time while retaining a fixed launch deadline.

## What changed

A scheduled glide or brake has a fixed launch tick and a later meeting tick. While the fish is waiting, the planner searches again every 250 ms. Its cooldown rules forbid a second delayed departure, so the new optimum can be an immediate departure to a different point at a different time. In the earlier [nine-second experiment](STRATEGIC_RESULTS.md), 37 of 94 delays were canceled because the new aim moved over 80 cm. In 16 of those 37 cases, the two predicted target centers at the original meeting time were within 80 cm. Fourteen were glides and two were brake requests. That count describes decisions at the first cancellation, not how many launches would succeed.

The new option compares both target centers at the original meeting tick, using the two forecasts in the fish's odometry frame. It compares the centers before the torus surface adjustment. It preserves the original aim and launch tick if the forecasts agree. A shift over 80 cm, an unavailable replacement plan, or more than 400 ms without a stereo measurement can still end a delay. The motor planner can override a requested glide, wait or launch. Both arms keep the same neural weights, clearance checks, gap-only memory, adaptive motor controls and nine-second forecast horizon. Only the cancellation calculation changes.

## How to reproduce

Use the compiled worker and checkpoints from the earlier experiment in D:\Colony. Choose an unused output directory in all three commands. The arm order alternates in balanced blocks. The scoring script checks matched trajectories to within 1 mm, and the audit checks the initial phase and speed ratio of each ordinary and fast loop pair. Unreal positions and contact labels enter only the offline analysis.

```powershell
.venv\Scripts\python -u python/open_water.py python/runs/school-1798485901454086700/latest.pt Local/commitment-test-1 --network python/runs/joint-1/latest.pt --first 23156 --physical --contact-network python/runs/physical-1/latest.pt --repeats 12 --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority --strategic python/runs/strategic-1/latest.pt --commitment
.venv\Scripts\python python/report_track_memory.py Local/commitment-test-1
.venv\Scripts\python python/audit_crossings.py Local/commitment-test-1 python/runs/strategic-1/latest.pt
```

The run produces `cases.csv`, `summary.json`, and separate `strategy-*.json` and `delays-*.csv` files. Per delay, the audit records the first time the rules disagree, if any. The labels `keep` and `cancel` describe what the same-time rule would do on that recorded history. The revised error is the forecast made at that first disagreement, measured against the target at the original meeting time. The body error measures distance from the original surface aim, even if the controller has since replanned. The audit excludes meetings after first contact. Each estimate uses its own odometry origin. Multiple delay sequences from one swim are correlated.
