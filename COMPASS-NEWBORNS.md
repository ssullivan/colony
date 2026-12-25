# A newborn trial for Compass

**Status** · Design only. Wait for the revised input contract and replacement checkpoint. No Compass code or weights run in Colony v83.

## What a newborn inherits

Give every Compass newborn the same trained instincts. At founder creation and birth, allocate a separate copy of every parameter tensor, empty fast weights and zero recurrent activity. Never clone a parent's learned state. Keep the inherited checkpoint immutable. Any later adaptation belongs to that fish alone, including during sleep. A saved fish resumes its own state. A new fish always starts blank apart from its instincts.

There is one unresolved design issue. The current school implementation appends moments to an array and attends over them. The target for Colony is to store learned route information in neural weights. Treat that school model as a reference for comparison. Before adoption, agree on a weight-based memory interface and test it against the reference. Substituting a new memory for attention over saved moments can change a trained model's behavior. Require a compatible checkpoint or retraining and report any loss. Do not quietly add a second route store to the Combined brain.

## Interface to check with the school

The table describes the present school interface. Freeze the revised schema, normalization, version, checkpoint digest and example input/output pairs before implementation.

| Student input | Colony source and boundary |
|---|---|
| Forward and sideways travel, turn | Capture the previous completed stroke in Hydro.move. Rotate the sensed displacement from the final body frame back into the starting frame using the sensed turn. Quantize travel to quarter units and turn to 1/128 radian. Start with zeros. No coordinate differences from the tank. |
| Pressure and climb | Use body.pressure at 1/64 and body.change at 1/16. Account for receptor lag during climbs. |
| Left, center and right whiskers | Capture Habitat.whiskers before other inputs are mixed into the decision. Quantize to 1/16. Validate against the tank, including shallow reefs. |
| Rock above and below | A real interface gap. The school computes nearby slab clearance. Colony needs short vertical receptor probes against local solid geometry with the same reach, body clearance and 1/8 output bins. Never pass floor numbers, shaft coordinates or wall identities. |
| Food in sight | Derive bearing, range and vertical offset from visible food before route cues and social targets are added. Preserve range, turbidity and occlusion. The current student uses range under 62 and vertical offset under 9. Test orchard food first, then check transfer to ordinary meals. |
| Just ate | Latch actual swallowing after the mouth and competition resolve, for the next observation. Digestive reward is a separate event. |
| Flower color, touch, skin pain | Await the new contract. Use visible colors, contact and the fish's own local sensations. No hidden sting label, species key or future outcome. |

Add a single target choice in pond.decide before the final safety reflexes. For the Compass groups, bypass competing route, pursuit and detour choices on the same stroke. Feed forward, right and down offsets to Pursuit.motor, then use the ordinary ledge motor, body, drag, brakes and energy costs. Validate the steep vertical approach separately. Keep panic, withdrawal, breathing and sleep available to every group. The current reference thinks every fourth stroke and updates its target relative to felt motion between decisions. Match its timing. Advance state once on committed strokes only. Browsing, imagining and inspecting a copy must leave the real brain unchanged.

## Matched trial

1. Start three copies of each seeded sea with identical founders, body traits, food, weather and hunter policy. **Colony** uses the current Combined controller. **Compass** has its own learned memory. **Compass wiped** has the same instincts and observations but loses learned memory before the scored return. For continuous seas, repeat the wipe at each decision as a separate, stricter control. Preserve immediate body sensations, the motor clock and current pose integration. Clear any cached destination derived from a forgotten route. Include a sham reset for the intact twin.
2. Validate isolation by changing one weight in a single fish and checking its sibling, parent and future newborn byte for byte. Check that memory erasure leaves inherited weights identical. Verify the observation stream and motor commands on matched practice replays before measuring outcomes.
3. Begin in still practice mazes. Then compare changing visibility, moving water, stings, predators and replenishing food, one change at a time. The original school scores do not establish transfer to those conditions. Finally mix equal numbers of the three groups in the same seas, rotate starting roles across replicates and keep ancestry labels invisible to the fish. Keep paired separate seas as the primary comparison because mixed schools affect one another.
4. Report first choice, arrivals, contacts and time including failures. In living seas report offspring reaching adulthood per founder, survival, net energy, harmful bites and compute per decision. Use the seed as the paired unit for intervals. Compare intact versus wiped first to isolate the contribution of memory. Report differences from Colony separately.

Use only the training portion of the [v78 schedule](VISIBILITY.md) for training. Keep its test swims out of training, model selection, tuning, replay and dream consolidation. The 64 sealed school seas remain closed until both brains and the scoring protocol are frozen. Never copy evaluation state back to a newborn checkpoint.
