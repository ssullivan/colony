"""Learn and measure short forecasts on complete, physically executed swims."""
import argparse
import json
from pathlib import Path

import torch
from torch.nn import functional as F

from .benchmark import fingerprint
from .foresight import CONTINUE, END, Forecast, imagine, initial
from .imitation import batch, load_split, losses
from .live import load_bundle, make_world
from .policy import load_student
from .sequences import read


@torch.no_grad()
def examples(student, episodes):
    """Flatten only after computing real, episode-local memories.

    Step t includes the exposure before command t. The motor label belongs
    to the response after that command. There is no next decision after
    contact, so the last row teaches the event and motors only.
    """
    examples = []
    for e in episodes:
        x = e['x']
        belief = student.beliefs(x[None])[0][0]
        event = torch.zeros(len(x), dtype=torch.long)
        event[-1] = END[e['terminal']]
        task = e.get('task')
        if task is None:
            directory = Path(e['source']).parent
            tasks = read(directory / 'experiment.json')['tasks']
            _, _, shape, _, water, _ = next(t for t in tasks if t[0] == e['seed'])
        else:
            shape, water = task['shape'], task['water']
        examples.append(dict(x=x, belief=belief, action=e['applied'], motors=e['actuator_after'],
                             event=event, left=torch.arange(len(x), 0, -1),
                             hidden=~e['visible'], ring=torch.full((len(x),), shape == 193),
                             delay=torch.full((len(x),), water[-1])))
    return {k: torch.cat([e[k] for e in examples]) for k in examples[0]}


def unroll(world, heads, data, start, horizon):
    state = initial(data['x'][start], data['belief'][start])
    for offset in range(horizon):
        # Repeat the terminal index for shorter rows and mask it out.
        # Even the padded examples cannot draw a label from the next fish.
        left = data['left'][start]
        i = start + torch.minimum(left - 1, torch.full_like(left, offset))
        state, logits = heads.step(world, state, data['action'][i])
        target = data['event'][i]
        next_index = i + (target == CONTINUE).long()
        memory = (state[1] - data['belief'][next_index]).square().mean(-1)
        motors = (state[2] - data['motors'][i]).square().mean(-1)
        event = F.cross_entropy(logits, target, reduction='none')
        yield i, left > offset, memory, motors, event, logits


def fit(world, heads, data, steps):
    optimizer = torch.optim.AdamW(heads.parameters(), lr=.003)
    for step in range(steps):
        start = torch.randint(len(data['x']), (192,))
        # Build up from one-step predictions to sequences. Long rollouts
        # force the model to use its own motor predictions after tick one.
        horizon = (1, 4, 8, 12, world.horizon)[min(4, step * 5 // steps)]
        total = 0.
        count = 0
        for i, valid, memory, motors, event, _ in unroll(world, heads, data, start, horizon):
            loss = memory * (data['event'][i] == CONTINUE) + motors + event
            total = total + loss[valid].sum()
            count = count + valid.sum()
        optimizer.zero_grad(set_to_none=True)
        (total / count).backward()
        torch.nn.utils.clip_grad_norm_(heads.parameters(), 1., error_if_nonfinite=True)
        optimizer.step()


@torch.no_grad()
def measure(world, heads, data):
    start = torch.arange(len(data['x']))
    action = data['action']
    groups = dict(all=start >= 0, delayed=data['delay'] > 0, immediate=data['delay'] == 0,
                  glide=action[:, 3] > 0, brake=(action[:, 2] == 0) & (action[:, 3] == 0),
                  reverse=action[:, 2] < 0, lost=data['hidden'],
                  sphere=~data['ring'], torus=data['ring'])
    report = {}
    for h, (i, valid, memory, motors, event, logits) in enumerate(
            unroll(world, heads, data, start, world.horizon), 1):
        if h not in (1, 4, 8, 12, 24):
            continue
        rows = report[h] = {}
        # Compare predicted memory to simply keeping the last real memory.
        # Holding still can be a strong baseline over a few camera frames.
        next_index = i + (data['event'][i] == CONTINUE).long()
        repeat = (data['belief'][start] - data['belief'][next_index]).square().mean(-1)
        for name, group in groups.items():
            eligible = valid & group
            alive = eligible & (data['event'][i] == CONTINUE)
            if alive.any():
                rows[name] = dict(ticks=int(eligible.sum()), memory_mse=float(memory[alive].mean()),
                                  repeat_mse=float(repeat[alive].mean()), motor_mse=float(motors[eligible].mean()),
                                  event_nll=float(event[eligible].mean()),
                                  predicted_end=float(1 - logits[eligible].softmax(-1)[:, 0].mean()),
                                  observed_end=float((~alive[eligible]).float().mean()))
            else:
                rows[name] = None
    return report


def improve(world, student, heads, real, horizon, steps):
    """Freeze the encoder, memory, critic and dynamics. Update the actor only."""
    student.actor.requires_grad_(True)
    optimizer = torch.optim.Adam(student.actor.parameters(), lr=1e-4)
    x = real['x'][real['valid']]
    belief = student.beliefs(real['x'])[0][real['valid']]
    history = []
    for _ in range(steps):
        indices = torch.randint(len(x), (256,))
        value, _ = imagine(world, heads, student, x[indices], belief[indices], horizon)
        imitation, _ = losses(student(real['x']), real, torch.tensor(1.))
        # Anchor each update in real behavior. An imagined high return is
        # a training signal only. It is never recorded as a physical hit.
        objective = imitation - value.mean()
        optimizer.zero_grad(set_to_none=True)
        objective.backward()
        torch.nn.utils.clip_grad_norm_(student.actor.parameters(), .5, error_if_nonfinite=True)
        optimizer.step()
        history.append(float(value.detach().mean()))
    return history


def load_heads(path, parent):
    ck = torch.load(path, weights_only=True, map_location='cpu')
    if ck['schema'] != 1 or ck['student'] != fingerprint(parent):
        raise ValueError('Forecast requires the exact memory and World it was trained with')
    heads = Forecast(ck['hidden'])
    heads.load_state_dict(ck['weights'])
    return heads.eval().requires_grad_(False), ck['horizon']


def train(bundle, student, dataset, out, real, steps=400, seed=119):
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    frozen = load_bundle(bundle)
    world = make_world(frozen)
    net = load_student(student, frozen['world'], frozen['vision'])
    ck = torch.load(student, map_location='cpu', weights_only=True)
    index = read(dataset / 'index.json')
    if ck['dataset_sha256'] != fingerprint(dataset / 'index.json'):
        raise ValueError('Use the matching imitation cache')
    train = load_split(dataset, index, 'train')
    dev = load_split(dataset, index, 'dev')
    held_out = {e['family'] for e in index['episodes'] if e['split'] != 'train'}
    for source in real:
        extra = torch.load(source, map_location='cpu', weights_only=True)
        if any(e['family'] in held_out for e in extra):
            raise ValueError('Student data overlaps held-out scenarios')
        train.extend(e for e in extra if e['x'][0, 84] == 1)
    hidden = ck['architecture']['hidden']
    heads = Forecast(hidden)
    fit(world, heads, examples(net, train), steps)
    heads.eval().requires_grad_(False)
    validation = measure(world, heads, examples(net, dev))
    # Four ticks cover 200 ms. Longer guesses compound errors. Require
    # the validation forecast to beat a persistent belief before using it.
    check = validation[4]['all']
    horizon = 4 if check and check['memory_mse'] < check['repeat_mse'] else 0
    out.mkdir(parents=True, exist_ok=False)
    torch.save(dict(schema=1, student=fingerprint(student), hidden=hidden,
                    weights=heads.state_dict(), horizon=horizon), out / 'forecast.pt')
    test = measure(world, heads, examples(net, load_split(dataset, index, 'test')))
    history = []
    if horizon:
        history = improve(world, net, heads, batch([e for e in train if 'imitate' in e]), horizon, 12)
        torch.save(dict(ck, weights=net.state_dict(), imagination=fingerprint(out / 'forecast.pt')),
                   out / 'imagined.pt')
    report = dict(dev=validation, test=test, horizon=horizon, imagined_return=history,
                  real=[str(p) for p in real], seed=seed, steps=steps)
    (out / 'report.json').write_text(json.dumps(report, indent=2, allow_nan=False))
    print('Validated horizon', horizon, check)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('bundle', 'student', 'dataset', 'out'):
        parser.add_argument(arg, type=Path)
    parser.add_argument('real', nargs='*', type=Path)
    parser.add_argument('--steps', type=int, default=400)
    parser.add_argument('--seed', type=int, default=119)
    train(**vars(parser.parse_args()))
