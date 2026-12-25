# Another Way · v83

[Try the weight intervention](https://ssullivan.github.io/colony/#place-cells) · [Practice results by sea](place-practice.json) · [Compass newborn trial design](COMPASS-NEWBORNS.md)

The default Combined swimmer learns a place network during its own life. When it keeps pushing without making progress, it can temporarily inhibit connections across the apparent obstruction and follow a longer, familiar route to food. A return journey can teach a path in either direction.

## What persists in the brain

[PlaceCells](place-cells.js) is a competitive neural layer with up to 160 units. Each swimmer starts with empty synapses. It learns online, without examples from other animals. The layer replaces the old arch trace and the six meal and breathing records for swimmers using **Learn routes in neural weights**. Existing trails are discarded on the first update. The six-place experiment remains available separately.

- **Input weights** tune each neuron to six signals. These are sine and cosine pairs for two integrated directions and pressure-derived depth. The fish accumulates quantized turn, skin slip and a learned estimate of drift. Contacts use the constrained motion estimate from v82. Depth has twice the tuning sensitivity of horizontal displacement. When no neuron matches, the layer recruits one by copying the current input. At capacity it reuses the least recently activated cell and removes its connections.
- **Recurrent weights** strengthen between successively active cells. Strength falls with the estimated distance between their preferred inputs. Both directions are strengthened by one traversal. The sparse weight matrix can be interpreted as a graph of learned transitions. The fish stores no sequence of past positions or list of waypoints.
- **Readout weights** associate activity with meals, later digestive feedback and easier breathing. A recently swallowed meal can receive delayed credit through the palate's existing eligibility trace. Food association strength fades and can weaken faster after a clear, fruitless return. An occluded or out-of-range location cannot trigger that negative observation.
- **Inhibition** comes from sustained effort with little net motion, including attempts to change depth. Nearby whisker or ledge signals help distinguish pressure against a surface. The active layer suppresses local connections that cross the apparent obstruction. Repeated effort can renew suppression. A successful crossing restores a connection immediately. Otherwise inhibition dissipates in about 556 strokes.

During a detour, reward activation spreads through the recurrent weights. Each neuron takes the strongest discounted input until activity settles. The swimmer reads a short direction from the local gradient and recomputes it each stroke. If reward cannot propagate, it briefly favors less recently used connections. The usual motor controller turns that direction into fin commands. Escape, breathing, feeding and withdrawal still take precedence.

**The learning rule and steering policy are programmed.** The learned route, associations and blocked connections live in the synapses. Current pose, recent effort, active neuron and drive to retreat are recurrent activity. The observatory decodes the weights for display. The fish never sees that drawing, absolute position, a door flag or the way through the maze. Migration resets the local network because the two basins have different geometry. Newborns inherit no route weights. The broader simulation still has separate systems for experiences such as social trust, dreams and taste. This release changes spatial learning.

## What changed the decision?

The [observatory demonstration](place-lesson.js) supplies two paths and a failed approach as synthetic movement, feeding and pressure cues. It uses the same plasticity rule as a living swimmer. Restore a single inhibited synapse pair and the preferred direction flips from back to forward. Erase the recurrent connections and there is no route signal. The test also transfers the learned weights into a copy with the same pose and drive. The preferred direction transfers with them. The example is a controlled intervention, separate from the free swims.

## Blocked route

The external school's four practice seas `reef-02` through `reef-05` contributed 12 layouts each per dimension. Two earlier practice seas were used during development. The school guided a swimmer along two routes, shut one passage and placed the swimmer near the obstruction. During the scored swim only Colony controlled the fins. All groups used the same `adaptive+solid` configuration and still water. The held-out v78 visibility swims and 64 sealed seas were excluded. No Compass model or training was used.

| Water | Condition | Right | Wrong | No choice | Arrived |
|---|---|---:|---:|---:|---:|
| Flat | v82 | 4 | 4 | 40 | 2 |
| Flat | v83 | 43 | 1 | 4 | 36 |
| Flat | v83, restore inhibited links | 6 | 1 | 41 | 3 |
| Flat | v83, erase place network after tour | 0 | 1 | 47 | 0 |
| Deep | v82 | 0 | 8 | 40 | 0 |
| Deep | v83 | 33 | 4 | 11 | 18 |
| Deep | v83, restore inhibited links | 3 | 0 | 45 | 3 |
| Deep | v83, erase place network after tour | 0 | 0 | 48 | 0 |

Each row covers 48 swims. Arrivals are a separate measure from first choices. The restore condition reopens every negative recurrent weight after each stroke. It leaves retreat, frustration, local avoidance and other memories intact. The erase condition removes the whole place layer including transient state once after the tour and permits relearning. The strongest evidence for closure learning comes from restoring the links. These are four independent practice seeds with related layouts. The result does not establish generalization to unseen seas, currents, hunters or survival.

## Reproduce

Run `node place-check.cjs` for weight transfer, recovery, safety, capacity, replay and water checks. Run `node place-browser.cjs` with Playwright for the diagram, interventions and saved worlds. The earlier arch-trace study can be replayed at v82 commit `eab252e`.

For the practice comparison, use a separate school copy with its tank, fish, tasks and blocked-route modules and the usual detached `colony-v82` and `colony-v83` directories. Use the 960-unit tank. The [runner](place-exam.cjs) accepts only the six named practice seeds. It runs each edition in a separate process.

```sh
for seed in reef-02 reef-03 reef-04 reef-05
do
  EDITION=v82 node place-exam.cjs /path/to/school-copy "$seed"
  EDITION=v83 node place-exam.cjs /path/to/school-copy "$seed"
done
```

The JSON field `uses` counts detour proposals before final motor reflexes. The field `contact` is the school’s mean fraction of strokes in contact with rock.
