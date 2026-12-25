# What can Colony borrow from zebrafish?

## A map and a recording answer different questions

The [FlyWire adult female fruit fly reconstruction](https://www.nature.com/articles/s41586-024-07558-y) reports 139,255 neurons and 54.5 million synapses between those neurons. The closest fish comparison is [Fish Fire&Wire](https://www.janelia.org/fish-firewire), a whole-brain draft for a six-day-old larval zebrafish covering roughly 140,000 neurons. Similar cell counts alone tell us little about the computations in each animal.

Janelia, Harvard and Google recorded activity in the same individual before imaging its tissue. They aligned the data so a researcher can ask both which neurons connect and which became active during behavior. The reconstruction extends to peripheral sensory structures and motor outputs. [Google's project overview](https://sites.research.google/gr/neural-mapping/datasets/) lists a 2026 draft. Janelia describes ongoing proofreading and restricted access for research groups. The larval map cannot establish adult circuitry or give us a trained Colony controller. No restricted data is included here.

Two other useful resources are available independently.

* [Fish1](https://fish1-release.storage.googleapis.com/paper.html) combines light and electron microscopy for a seven-day-old animal. It includes molecular annotations for excitatory and inhibitory populations. It is a separate structural dataset with incomplete circuit coverage.
* [ZAPBench](https://research.google/pubs/zapbench-a-benchmark-for-whole-brain-activity-prediction-in-zebrafish-2/) provides recordings of more than 70,000 neurons for testing whether a model can predict future activity. A model that predicts a recording well still needs a behavioral test.

## A test for the swimming model

**Implemented in [v67](LEARNING-TO-SWIM.md).** The lane test compares matched copies, including a control that receives a different swimmer’s views. The design below motivated the experiment.

[Ahrens and colleagues](https://www.nature.com/articles/nature11057) varied visual feedback during virtual swimming and saw larval zebrafish adjust motor output. Colony can ask a related question using its rotating body frame and repeated glimpses of kelp.

Give two copies the same history of commands and visual motion. Change the displacement produced per stroke in one copy. Does the fish notice the mismatch, compensate and retain an aftereffect when the original response returns? Compare a frozen learner and a control that sees another fish's replay. Keep the visual evidence, the internal estimate, the chosen movement and actual displacement in separate traces.

For that test, hide ground velocity from path integration. In the moving-water simulation, body velocity includes advection. Reading it directly could solve part of the test without learning. Score with the simulator's true trajectory only after the fish has acted. Keep trial animals, held-out seeds and fitted parameters separate from the data used to design the test.
