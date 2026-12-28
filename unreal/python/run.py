"""Run a single lockstep fish. Launch Unreal first."""
import argparse
import json
from pathlib import Path
import time
import numpy as np
import torch
from brain import Brain, update
from bridge import Colony

ROOT = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("benchmark", "train", "evaluate"))
    parser.add_argument("--steps", type=int, default=256)
    parser.add_argument("--seed", type=int)
    parser.add_argument("--config", type=Path, default=ROOT / "gru.json")
    parser.add_argument("--resume", type=Path)
    parser.add_argument("--save-eyes", type=Path)
    parser.add_argument("--blind", choices=("left", "right"))
    args = parser.parse_args()
    training = args.mode == "train"
    if args.seed is None:
        args.seed = 42 if training else 1000042
    if args.steps < 1:
        parser.error("--steps must be positive")
    torch.manual_seed(args.seed)
    torch.set_num_threads(2)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    config = json.loads(args.config.read_text())
    model = Brain(**config).to(device)
    opt = torch.optim.Adam(model.parameters(), lr=3e-4)
    offset = 0
    if args.resume:
        saved = torch.load(args.resume, map_location=device, weights_only=True)
        model.load_state_dict(saved["model"])
        opt.load_state_dict(saved["optimizer"])
        offset = saved["step"]
    if training:
        from torch.utils.tensorboard import SummaryWriter
        folder = ROOT / "runs" / f"{config['memory']}-{time.time_ns()}"
        writer = SummaryWriter(str(folder))
        print(folder, flush=True)

    def tensors(obs):
        eyes = torch.tensor(obs["eyes"], device=device).unsqueeze(0)
        if args.blind:
            eyes[:, int(args.blind == "right")] = 0
        return eyes, torch.tensor(obs["sensors"], device=device).unsqueeze(0)

    env = Colony()
    state = initial = None
    rollout, inference, exchange = [], [], []
    episode = successes = 0
    collisions = 0
    depths, success_times = [], []
    total_reward = simulated = 0.
    try:
        obs, info = env.reset(seed=args.seed)
        episode_start = info["seconds"]
        start = time.perf_counter()
        for i in range(1, args.steps + 1):
            before = time.perf_counter()
            with torch.no_grad():
                eyes, sensors = tensors(obs)
                dist, value, state = model(eyes, sensors, state)
                action = dist.sample() if training else dist.mean
                motors = action.tanh()[0].cpu().numpy()
            sent = time.perf_counter()
            inference.append(sent - before)
            previous = info["seconds"]
            previous_hits = info["hits"]
            obs, reward, terminal, truncated, info = env.step(motors)
            exchange.append(time.perf_counter() - sent)
            simulated += info["seconds"] - previous
            depths.append(float(obs["sensors"][0]))
            collisions += info["hits"] - previous_hits
            if terminal:
                success_times.append(info["seconds"] - episode_start)
            total_reward += reward
            successes += int(terminal)
            if training:
                rollout.append((eyes, sensors, action, dist.log_prob(action).sum(-1),
                                value, torch.tensor([reward], device=device)))
                if terminal or truncated or len(rollout) >= 64 or i == args.steps:
                    with torch.no_grad():
                        bootstrap = 0. if terminal else model(*tensors(obs), state)[1][0]
                    loss = update(model, opt, rollout, initial, bootstrap)
                    initial = state
                    rollout.clear()
                    writer.add_scalar("ppo/loss", loss, offset+i)
                    writer.add_scalar("task/distance_m", info["distance"], offset+i)
                    torch.save(dict(model=model.state_dict(), optimizer=opt.state_dict(),
                                    step=offset+i, config=config, seed=args.seed), folder / "latest.pt")
            if terminal or truncated:
                episode += 1
                if i < args.steps:
                    obs, info = env.reset(seed=args.seed + episode)
                    episode_start = info["seconds"]
                    state = initial = None
        elapsed = time.perf_counter() - start
        if args.save_eyes:
            args.save_eyes.write_bytes(obs["eyes"].tobytes())
        print(json.dumps(dict(device=device, parameters=sum(p.numel() for p in model.parameters()),
                              observations_s=args.steps / elapsed, realtime=simulated / elapsed,
                              mean_inference_ms=np.mean(inference)*1000,
                              mean_step_ms=np.mean(exchange)*1000, steps=args.steps,
                              finished=episode, successes=successes, reward=total_reward,
                              success_rate=successes / episode if episode else None,
                              collisions=collisions, depth_std_m=np.std(depths),
                              mean_success_seconds=np.mean(success_times) if successes else None,
                              final_distance_m=info["distance"]), indent=2))
    finally:
        env.close()
        if training:
            writer.close()


if __name__ == "__main__":
    main()
