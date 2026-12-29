"""Export public excerpts of Colony replay HTML. Keep private source logs outside the site.

Run with a desktop Python environment containing Pillow. Provide the path to Colony's
Local directory after generating its rotation-study-1 and rotation-before replays.
"""
import argparse
import base64
import io
import json
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parents[1] / "unreal/guide/interception/data"
CASES = {
    "rotation-translate-1/replay": {
        "ring": 1012783236, "lift": 1314091952, "slide": 1058239408, "rise": 501078148,
    },
    "rotation-tilt-test-1/replay": {
        "tilt55": 274258598, "tilt70": 265069539, "tilt20": 347780352, "tilt37": 990664893,
    },
    "rotation-study-1/replay": {
        "direct": 1641727285, "wait": 1405673725, "late": 1641727221,
    },
    "rotation-before/open": {
        "loop": 1991217389, "accelerate": 1991218405, "zigzag": 1991217405, "rectangle": 1991218365,
    },
    "rotation-before/pulse": {"minimum": 1497891991, "medium": 1497892055},
}
COLS, ROWS = 4, 8
COUNT = COLS * ROWS
FRAME_KEYS = "phase speed travel wait tail stop range_m age fix angle bearing error pulse_cm radius control glide escape deadline release".split()
RESULT_KEYS = "arm seed first_s marked error_deg timed touch_radius_cm touched".split()


def subset(data, keys):
    return {key: data[key] for key in keys if data.get(key) is not None}


def compact(data):
    if isinstance(data, float):
        return round(data, 4)
    if isinstance(data, dict):
        return {k: compact(v) for k, v in data.items()}
    if isinstance(data, list):
        return [compact(v) for v in data]
    return data


def read_positions(log):
    # The moving logs use centimeters with a start depth of 450 cm.
    # Only the recorded spatial traces, never full worker records, leave this script.
    labels = {}
    for line in log.read_text(errors="replace").splitlines():
        if "OPEN_LABEL " in line:
            key, *numbers = line.split("OPEN_LABEL ")[1].split()
            labels[int(key)] = [(float(n) - (450 if i % 3 == 2 else 0)) / 100 for i, n in enumerate(numbers)]
    return labels


def write_images(frames, name):
    for start in range(0, len(frames), COUNT):
        part = frames[start:start+COUNT]
        atlas = Image.new("L", (512 * COLS, 256 * ((len(part)+COLS-1)//COLS)))
        for i, frame in enumerate(part):
            image = Image.open(io.BytesIO(base64.b64decode(frame["eyes"])))
            assert image.size == (512, 256)
            atlas.paste(image, (i % COLS * 512, i // COLS * 256))
        atlas.save(OUT / f"{name}-{start//COUNT}.webp", quality=82, method=3)


def export(local):
    OUT.mkdir(exist_ok=True, parents=True)
    labels = read_positions(local / "hybrid-open-1/worker-8.log")
    for directory, cases in CASES.items():
        for slug, seed in cases.items():
            source = local / directory / f"{seed}.html"
            if not source.exists():
                source = source.with_name("index.html")
            page = source.read_text(encoding="utf8")
            replay, _ = json.JSONDecoder().raw_decode(page.split("const study=", 1)[1])
            assert replay["seed"] == seed and replay["dt"] == .05
            for arm, stream in replay["arms"].items():
                frames, result = stream["frames"], stream["result"]
                assert result["arm"] == arm and result["seed"] == seed
                if result["touched"]:
                    assert abs(.05 * len(frames) - result["first_s"]) < 1e-6
                name = slug + "-" + arm
                payload = dict(result=subset(result, RESULT_KEYS), frames=[])
                if "schedule" in result:
                    payload["schedule"] = subset(result["schedule"], ["commit_s", "planned_contact_s", "lead_s"])
                    payload["holds"] = [subset(hold, ["start_s", "back_s", "fix_s", "release_s", "far_s"])
                                        for hold in result["waits"]]
                if "eyes" in frames[0]:
                    write_images(frames, name)
                    payload["sheet"] = {"count": COUNT, "columns": COLS}
                for i, frame in enumerate(frames):
                    assert abs(frame["t"] - .05*i) < 1e-6
                    out = subset(frame, FRAME_KEYS)
                    if "sheet" in payload:
                        # Decimate only the polyline for display. Preserve endpoints at crop edges.
                        out["outlines"] = [[kind, [[round(x), round(y)] for x, y in points[:-1:4]+points[-1:]]]
                                           for kind, points in frame["outlines"]]
                    else:
                        out["xyz"] = labels[frame["ack"]]
                        out["aim"] = frame["aim"]
                    payload["frames"].append(out)
                (OUT / f"{name}.json").write_text(json.dumps(compact(payload), allow_nan=False, separators=(",", ":")))
                print(name, len(frames), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("local", type=Path)
    export(parser.parse_args().local)
