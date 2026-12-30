"""Recurrent proximal policy optimization (PPO) from real independent swims."""
import argparse
import json
from pathlib import Path
from time import perf_counter

import torch
from torch.distributions import Bernoulli, Normal
from torch.nn import functional as F

from .benchmark import fingerprint
from .contracts import Request
from .imitation import batch, load_split, losses
from .live import LESSONS, load_bundle, run, schedule
from .policy import PITCH_LIMIT, YAW_LIMIT, load_student
from .sequences import read


# A Gaussian can draw arbitrarily large numbers. Squash them into the
# physical range before sending them to Pilot. Record the original sample
# so we never need to invert an action rounded to the physical limit.
CENTER = torch.tensor([0., 0., .35])
SPAN = torch.tensor([PITCH_LIMIT, YAW_LIMIT, 1.25])
NOISE = torch.tensor([.04, .04, .15])  # Smaller turns than drive changes at 20 Hz.


def distribution(movement, glide):
    mean = ((movement - CENTER) / SPAN).clamp(-.995, .995).atanh()
    return Normal(mean, NOISE), Bernoulli(logits=glide)


def log_probability(normal, coast, raw, glide):
    # The transformation to pilot units is the same for old and new
    # policies. Its change of density cancels in the probability ratio.
    return normal.log_prob(raw).sum(-1) + coast.log_prob(glide)


def sample_action(row, belief, movement, glide):
    normal, coast = distribution(movement, glide)
    raw, bit = normal.sample(), coast.sample()
    likelihood = log_probability(normal, coast, raw, bit)
    request = Request(*(CENTER + SPAN * raw.tanh()).tolist(), bool(bit))
    return request, torch.cat((raw, bit[None], likelihood[None]))


def advantages(reward, value, *, cutoff_value=0., decay=.95):
    """One complete swim, or a prefix with the value of its next real observation.

    Give every eventual hit equal credit, including one after a long wait.
    The decay controls how many prediction errors inform an actor update.
    It never discounts the score used to train the probability head.
    """
    returns = reward.flip(0).cumsum(0).flip(0) + cutoff_value
    errors = reward - value
    errors[:-1] += value[1:]
    errors[-1] += cutoff_value
    advantage = torch.empty_like(errors)
    running = 0.
    for i in reversed(range(len(errors))):
        running = errors[i] + decay * running
        advantage[i] = running
    return advantage, returns


def objective(model, episode, check=False, clip=.2):
    x = episode['x']
    movement, glide, value, _ = model(x[None])
    normal, coast = distribution(movement[0], glide[0])
    sample = episode['sample']
    new = log_probability(normal, coast, sample[:, :3], sample[:, 3])
    old = sample[:, 4]
    if check:
        # Replaying the entire sequence must reproduce the sampling policy
        # before any update. A reset or stale checkpoint invalidates PPO.
        torch.testing.assert_close(new.detach(), old, atol=.002, rtol=.0002)
    cutoff = episode.get('cutoff_value', 0.)
    if cutoff and episode.get('terminal') is not None:
        raise ValueError('Only a truncated training prefix can bootstrap its value')
    advantage, target = advantages(episode['reward'], episode['value'], cutoff_value=cutoff)
    ratio = (new - old).exp()
    gain = torch.minimum(ratio * advantage, ratio.clamp(1 - clip, 1 + clip) * advantage)
    # Credit a recovery to the value of being in that state. An emergency
    # command was imposed externally, so it supplies no policy gradient.
    actor = -gain.masked_fill(episode['forced'], 0.).sum()
    critic = F.binary_cross_entropy_with_logits(value[0], target, reduction='sum')
    return actor, critic


def update(model, optimizer, episodes, policy_hash, teacher=None, weight=0., epochs=3):
    if not episodes or any(e['policy'] != policy_hash or 'sample' not in e for e in episodes):
        raise ValueError('PPO requires fresh sampled actions from one policy')
    ticks = sum(len(e['x']) for e in episodes)
    voluntary = max(1, sum(int((~e['forced']).sum()) for e in episodes))
    started = perf_counter()
    for epoch in range(epochs):
        optimizer.zero_grad(set_to_none=True)
        pairs = [objective(model, e, check=epoch == 0) for e in episodes]
        actor, critic = map(sum, zip(*pairs))
        loss = actor / voluntary + .5 * critic / ticks
        if weight:
            # Demonstrations have no on-policy log probability. Keep their
            # imitation loss separate and fade it out across collections.
            imitation, _ = losses(model(teacher['x']), teacher, torch.tensor(1.))
            loss = loss + weight * imitation
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), .5, error_if_nonfinite=True)
        optimizer.step()
    seconds = perf_counter() - started
    return dict(learner_s=seconds, ticks_per_second=ticks * epochs / seconds,
                swims_per_second=len(episodes) * epochs / seconds, ticks=ticks,
                assisted_ticks=ticks - sum(int((~e['forced']).sum()) for e in episodes),
                hits=sum(int(e['reward'][-1]) for e in episodes), imitation_weight=weight)


def train(bundle, initial, dataset, out, records, seed, rounds=1, repeats=1, through='fixed'):
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    frozen = load_bundle(bundle)
    model = load_student(initial, frozen['world'], frozen['vision']).requires_grad_(True)
    optimizer = torch.optim.Adam(model.parameters(), lr=1e-4)
    ck = torch.load(initial, map_location='cpu', weights_only=True)
    if ck['dataset_sha256'] != fingerprint(dataset / 'index.json'):
        raise ValueError('Use the original imitation cache')
    teacher = batch(load_split(dataset, read(dataset / 'index.json'), 'train'))
    out.mkdir(parents=True, exist_ok=False)
    current = initial
    log = []
    for i in range(rounds):
        # Keep the easier tasks in the mix as the water and goals become
        # harder. A reef requires its own worker, even for a single swim.
        stage = min(LESSONS.index(through), i + 2) if rounds > 1 else LESSONS.index(through)
        lessons = LESSONS[:stage + 1]
        tasks = schedule(seed + i, lessons, repeats)
        episodes = []
        start = perf_counter()
        for reef in (False, True):
            group = [t for t in tasks if (t['lesson'] == 'reef') == reef]
            if group:
                path = records / f'ppo-{seed}-{i}-{"reef" if reef else "open"}'
                episodes += run(bundle, path, group, {'sample': (current, lambda *_: dict(choose=sample_action))}, reef)
        collection = perf_counter() - start
        weight = .1 * (rounds - i - 1) / max(rounds - 1, 1)
        result = update(model, optimizer, episodes, fingerprint(current), teacher, weight)
        log.append(dict(result, collection_s=collection, steps_per_second=result['ticks'] / collection))
        current = out / f'policy-{i+1}.pt'
        torch.save(dict(ck, weights=model.state_dict(), parent=fingerprint(initial), rl_seed=seed,
                        rounds=i+1), current)
        (out / 'report.json').write_text(json.dumps(log, indent=2))
        print(log[-1], flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('bundle', 'initial', 'dataset', 'out', 'records'):
        parser.add_argument(arg, type=Path)
    parser.add_argument('--seed', type=int, required=True)
    parser.add_argument('--rounds', type=int, default=1)
    parser.add_argument('--repeats', type=int, default=1)
    parser.add_argument('--through', choices=LESSONS, default='fixed')
    train(**vars(parser.parse_args()))
