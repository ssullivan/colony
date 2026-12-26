#!/usr/bin/env bash
# Run from the repository root with numpy and CPU PyTorch installed.
set -euo pipefail
root=$(mktemp -d)
echo "Recording directory: $root"
mkdir "$root"/{life,samples,fine,fine-life}
lab=experiments/eye
export COLONY_GRAY=4
for i in {1..24}; do
  for mode in normal frozen shuffle rotate sparse both; do
    node "$lab/lives.cjs" "$i" "$mode" >"$root/life/$i-$mode.json"
  done
  node "$lab/record.cjs" "$i" "$root/samples" >"$root/samples/$i.json"
  for mode in normal sparse both; do
    node "$lab/replay.cjs" "$i" "$mode" "$root/samples"
  done
  python3 "$lab/probes.py" "$root/samples" "$i" >"$root/$i.score"
  python3 "$lab/probes.py" "$root/samples" "$i" --replay >"$root/samples/$i.post"
  COLONY_GRAY=8 node "$lab/record.cjs" "$i" "$root/fine" >"$root/fine/$i.json"
  COLONY_GRAY=8 node "$lab/lives.cjs" "$i" normal >"$root/fine-life/$i.json"
  python3 "$lab/probes.py" "$root/fine" "$i" >"$root/fine/$i.score"
done
python3 "$lab/summarize.py" "$root"
