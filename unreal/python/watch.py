"""Live, single-fish recurrent PPO. All decisions use Brain(eyes, sensors, state)."""
import argparse
from collections import deque
from pathlib import Path
import json
import struct
import time
import torch
from torch.utils.tensorboard import SummaryWriter
from brain import Brain, update
from bridge import Colony
from inspect_brain import Inspector

ROOT = Path(__file__).resolve().parent
PANEL = struct.Struct("<7I3f12I")


def inputs(obs, device):
    return tuple(torch.tensor(obs[key], device=device).unsqueeze(0)
                 for key in ("eyes", "sensors"))


def train(args):
    torch.set_num_threads(3)
    torch.manual_seed(args.seed)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    config = json.loads((ROOT / "gru.json").read_text())
    model = Brain(**config).to(device)
    # A forward prior makes the first trials encounter obstacles. No action
    # sequence, pose, time, seed, range or reward is supplied to the actor.
    with torch.no_grad():
        model.motor.weight.mul_(.25)
        model.motor.bias.copy_(torch.tensor([.85, 0., .04, 0.]))
        model.log_std.copy_(torch.tensor([-.95, -2., -.85, -1.35]))
    opt = torch.optim.Adam(model.parameters(), lr=1.5e-4)
    offset = completed = wins = updates = 0
    history = deque([0]*12, maxlen=12)
    if args.resume:
        saved = torch.load(args.resume, weights_only=True, map_location=device)
        model.load_state_dict(saved["model"])
        opt.load_state_dict(saved["optimizer"])
        offset, completed, wins, updates = (saved[k] for k in
                                           ("step", "completed", "wins", "updates"))
        history.extend(saved["history"])
        args.seed = saved["seed"]
    folder = ROOT / "runs" / f"reef-{time.time_ns()}"
    folder.mkdir(parents=True)
    print(folder, device, flush=True)
    env = Colony(timeout=120, horizon=240)
    inspector = Inspector(model)
    writer = SummaryWriter(str(folder), flush_secs=5)
    step, best, score, rate = offset, 0., 0., 0.
    budget = offset + args.steps

    def panel(stage=1):
        env.panel = PANEL.pack(stage, step, budget, completed+1, updates, wins,
                               completed, score, best, rate, *history)

    def checkpoint():
        data = dict(model=model.state_dict(), optimizer=opt.state_dict(), config=config,
                    seed=args.seed, step=step, completed=completed, wins=wins,
                    updates=updates, history=list(history))
        torch.save(data, folder / "writing.tmp")
        (folder / "writing.tmp").replace(folder / "latest.pt")

    try:
        env.read()
        if env.mem[76:80] != b"TRN1":
            raise RuntimeError("Start Colony with -Lockstep -WatchTraining.")
        start = time.monotonic()
        while step < budget:
            score = best = 0.
            seed = args.seed + completed
            panel()
            obs, info = env.reset(seed=seed)
            best = info["distance"]
            state = initial = None
            rollout = []
            while step < budget:
                with torch.no_grad():
                    eyes, sensors = inputs(obs, device)
                    dist, value, next_state = inspector.infer(
                        model, eyes, sensors, state, info["seq"] // 2)
                    if step % 32 == 0:
                        # Counterfactual on the same recurrent state, never sent to UE.
                        blank = model(torch.zeros_like(eyes), sensors, state)[0]
                        delta = (dist.mean.tanh()-blank.mean.tanh()).abs().mean()
                        writer.add_scalar("diagnostics/blank_eye_motor_delta", delta.item(), step)
                    state = next_state
                    raw = dist.sample()
                    motors = raw.tanh()[0].cpu().numpy()
                rate = (step-offset)/max(.001, time.monotonic()-start)
                panel()
                obs, reward, arrived, timeout, info = env.step(motors)
                step += 1
                # A contact with the sphere can coincide with first arrival.
                # End earlier contacts immediately, with a total cost of 2.
                crash = bool(info["hits"]) and not arrived
                reward -= 1.8 * crash
                stop = crash or arrived
                best = min(best, info["distance"])
                score += reward
                rollout.append((eyes, sensors, raw, dist.log_prob(raw).sum(-1), value,
                                torch.tensor([reward], device=device)))
                if stop or timeout or len(rollout) == 64 or step == budget:
                    with torch.no_grad():
                        bootstrap = 0. if stop else model(*inputs(obs, device), state)[1][0]
                    loss = update(model, opt, rollout, initial, bootstrap)
                    rollout.clear()
                    initial = state
                    updates += 1
                    writer.add_scalar("ppo/loss", loss, step)
                    writer.add_scalar("task/range_m", info["distance"], step)
                    writer.add_scalar("speed/steps_s", rate, step)
                    if stop or timeout:
                        completed += 1
                        wins += int(arrived)
                        history.append(1 if arrived else 2 if crash else 3)
                        metrics = dict(step=step, episode=completed, seed=seed,
                                       updates=updates, reward=score, closest_m=best,
                                       arrived=int(arrived), hits=info["hits"],
                                       success_rate=wins/completed, steps_s=rate)
                        for key, val in metrics.items():
                            writer.add_scalar("episode/"+key, val, step)
                        line = json.dumps(metrics)
                        print(line, flush=True)
                        with (folder / "episodes.jsonl").open("a") as log:
                            print(line, file=log)
                    checkpoint()
                    if stop or timeout:
                        break
        panel(2)
        env.exchange([0.]*4)
    except (KeyboardInterrupt, ConnectionError):
        print("Stopped. Last completed optimizer update is in latest.pt", flush=True)
    finally:
        inspector.close()
        writer.close()
        env.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--steps", type=int, default=50000)
    parser.add_argument("--resume", type=Path)
    args = parser.parse_args()
    if args.steps < 1:
        parser.error("--steps must be positive")
    train(args)
