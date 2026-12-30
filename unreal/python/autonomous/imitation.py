"""Train on whole teacher swims and compare against two simpler alternatives."""
import argparse
from copy import deepcopy
import json
from pathlib import Path
from time import perf_counter

import torch
from torch.nn import functional as F
from torch.nn.utils.rnn import pad_sequence

from .benchmark import fingerprint
from .policy import Student, bounded, HISTORY_WIDTH, INPUTS, PITCH_LIMIT, YAW_LIMIT


def load_split(root, index, part):
    path = root / (part + '.pt')
    if fingerprint(path) != index['hashes'][part]:
        raise ValueError('Dataset changed since indexing: ' + part)
    return torch.load(path, map_location='cpu', weights_only=True)


def batch(episodes):
    # Pad on the right only. The GRU moves forward in time so the padding
    # cannot alter a real prediction, and neither loss scores padded frames.
    def pad(key):
        return pad_sequence([e[key] for e in episodes], batch_first=True)

    x = pad('x')
    lengths = torch.tensor([len(e['x']) for e in episodes])
    valid = torch.arange(x.size(1))[None, :] < lengths[:, None]
    reward = pad('reward')
    returns = reward.flip(1).cumsum(1).flip(1)
    return dict(x=x, valid=valid, imitate=valid & pad('imitate'),
                target=pad('target'), returns=returns, lengths=lengths)


def losses(output, data, glide_weight):
    motion, glide, value, _ = output
    mask = data['imitate']
    target = data['target']
    # A rare switch from full speed to braking matters more than one extra
    # tick of a long cruise. Give switches extra weight during fitting only.
    previous = data['x'][..., -HISTORY_WIDTH:]
    switch = (target[..., 2] - previous[..., 2]).abs() >= .4
    error = F.smooth_l1_loss(motion, target[..., :3], reduction='none', beta=.1)
    steering = error[..., :2].mean(-1)
    drive = error[..., 2] * (1. + switch)
    coast = F.binary_cross_entropy_with_logits(glide, target[..., 3], reduction='none',
                                                pos_weight=glide_weight)
    imitation = (steering * 4 + drive + .25 * coast)[mask].mean()
    # An override is a poor example of voluntary movement, but its outcome
    # still teaches the critic about the risk of reaching that situation.
    # Weight episodes equally so a timeout does not count as several hits.
    value_loss = F.binary_cross_entropy_with_logits(value, data['returns'], reduction='none')
    critic = ((value_loss * data['valid']).sum(1) / data['lengths']).mean()
    return imitation, critic


def change_mask(data):
    # Score real changes separately from subpixel tracking corrections.
    # First frames have no command to repeat, so exclude them from a paired
    # comparison. Also publish errors on every eligible tick.
    previous = data['x'][..., -HISTORY_WIDTH:][..., :4]
    difference = (data['target'] - previous).abs()
    changed = ((difference[..., :2].amax(-1) >= .1) |
               (difference[..., 2] >= .4) | (difference[..., 3] > 0))
    changed[:, 0] = False
    return data['imitate'] & changed


def action_error(prediction, data, mask):
    if not mask.any():
        return None
    delta = (prediction - data['target']).abs()[mask].mean(0)
    # Express errors as fractions of each command's physical span. This
    # prevents a meter per second and a radian per second being added raw.
    span = delta.new_tensor([2 * PITCH_LIMIT, 2 * YAW_LIMIT, 2.5, 1.])
    return dict(ticks=int(mask.sum()), scaled_mae=float((delta / span).mean()),
                pitch_mae_rad_s=float(delta[0]), yaw_mae_rad_s=float(delta[1]),
                speed_mae_mps=float(delta[2]), glide_error=float(delta[3]))


def confusion(prediction, data):
    # Halfway from zero to the economy drive is the boundary for braking.
    # A glide can have any speed because momentum carries the fish forward.
    def classes(action):
        drive = torch.ones_like(action[..., 2], dtype=torch.long)
        drive[action[..., 2].abs() < .4] = 0
        drive[action[..., 3] > 0] = 2
        return drive[data['imitate']]

    pairs = 3 * classes(data['target']) + classes(prediction)
    return torch.bincount(pairs, minlength=9).view(3, 3).tolist()


def calibration(probability, data):
    # Brier score is a mean squared probability error. A confident wrong
    # prediction costs more than an uncertain one. Also show observed rates
    # so a small number of independent swims is never mistaken for thousands.
    valid = data['valid']
    outcome = data['returns']
    squared = (probability - outcome).square() * valid
    bins = []
    for i in range(5):
        selected = valid & ((probability * 5).long().clamp_max(4) == i)
        if selected.any():
            bins.append(dict(ticks=int(selected.sum()), forecast=float(probability[selected].mean()),
                             observed=float(outcome[selected].mean())))
    return dict(swims=len(valid), hits=int(outcome[:, 0].sum()),
                start_brier=float(squared[:, 0].mean()),
                brier=float((squared.sum(1) / data['lengths']).mean()), bins=bins)


def metrics(prediction, data, probability=None):
    eligible = data['imitate'].clone()
    eligible[:, 0] = False
    result = dict(all=action_error(prediction, data, eligible),
                  changes=action_error(prediction, data, change_mask(data)),
                  confusion=confusion(prediction, data))
    if probability is not None:
        result['value'] = calibration(probability, data)
    return result


@torch.inference_mode()
def evaluate(net, data):
    movement, coast, value, _ = net(data['x'])
    prediction = torch.cat((bounded(movement), (coast >= 0).unsqueeze(-1)), -1)
    return metrics(prediction, data, value.sigmoid())


def windows(data, starts, width=48, count=32):
    """Sample real causal subsequences, retaining the episode-level return."""
    episode, start = starts[torch.randint(len(starts),(count,))].T
    indices = start[:,None]+torch.arange(width)
    valid = indices<data['lengths'][episode,None]
    indices = indices.clamp_max(data['x'].size(1)-1)
    result = {k:data[k][episode[:,None],indices] for k in ('x','target','returns','imitate')}
    result['valid'] = valid
    result['lengths'] = valid.sum(1)
    result['imitate'] &= valid
    # Prevent dependence on the previous teacher request during free swimming.
    # Keep the recorded motor and body response, and the original history for scoring.
    result['input'] = result['x'].clone()
    mask = torch.rand(count)<.5
    result['input'][mask,:,-HISTORY_WIDTH:-HISTORY_WIDTH+4] = 0.
    return result


def fit(train, dev, architecture, epochs, seed, window_steps=0):
    torch.manual_seed(seed)
    net = Student(**architecture)
    net.normalize_from(train['x'][train['valid']])
    optimizer = torch.optim.AdamW(net.parameters(), lr=.003)
    positive = train['target'][..., 3][train['imitate']].mean()
    # Rare glides need a useful gradient, without making a single example
    # dominate a batch. Do not reweight success labels used for calibration.
    weight = ((1 - positive) / positive.clamp_min(.001)).sqrt().clamp(1., 5.)
    best = float('inf')
    started = perf_counter()
    history = []
    if window_steps:
        starts = train['imitate'].nonzero()
    for epoch in range(1, epochs + 1):
        net.train()
        for _ in range(window_steps or 1):
            data = windows(train,starts) if window_steps else train
            optimizer.zero_grad(set_to_none=True)
            actor, critic = losses(net(data.get('input',data['x'])), data, weight)
            (actor + .2 * critic).backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1.)
            optimizer.step()
        report = evaluate(net.eval(), dev)
        # Keep smooth swimming as well as switching. Selecting solely on
        # switches can favor a controller that changes its mind every tick.
        score = report['all']['scaled_mae'] + .25 * report['value']['brier']
        if report['changes']:
            score += report['changes']['scaled_mae']
        history.append(dict(epoch=epoch, imitation=float(actor.detach()),
                            critic=float(critic.detach()), dev_score=score))
        if score < best:
            best, selected, weights = score, epoch, deepcopy(net.state_dict())
    elapsed = perf_counter() - started
    net.load_state_dict(weights)
    ticks = 48*32*window_steps if window_steps else int(train['valid'].sum())
    return net, dict(selected_epoch=selected, seconds=elapsed, history=history,
                     ticks_per_second=ticks * epochs / elapsed)


def train_models(dataset, out, epochs=60, hidden=128, seed=73, residual_speed=False,
                 absolute_steering=False,window_steps=0):
    if window_steps<0 or (window_steps and (not absolute_steering or residual_speed)):
        raise ValueError('Masked windows require absolute steering and speed')
    if min(epochs, hidden) <= 0:
        raise ValueError('Epoch count and hidden width must be positive')
    torch.set_num_threads(1)
    index = json.loads((dataset / 'index.json').read_text())
    if tuple(index['inputs']) != INPUTS or index['schema'] != 1:
        raise ValueError('Incompatible dataset')
    train = batch(load_split(dataset, index, 'train'))
    dev = batch(load_split(dataset, index, 'dev'))
    if not train['imitate'].any() or not dev['imitate'][:, 1:].any():
        raise ValueError('Need non-override decisions in training and development')
    out.mkdir(parents=True, exist_ok=False)
    metadata = dict(schema=1, inputs=INPUTS, world=index['world'], vision=index['vision'],
                    dataset_sha256=fingerprint(dataset / 'index.json'), seed=seed, epochs=epochs)
    report = dict(metadata, window_steps=window_steps, confusion_order=['brake', 'drive', 'glide'], models={})
    networks = {}
    for name, recurrent in [('recurrent', True), ('memoryless', False)]:
        architecture = dict(hidden=hidden, recurrent=recurrent,absolute_steering=absolute_steering)
        if residual_speed:
            architecture['residual_speed'] = True
        net, log = fit(train, dev, architecture, epochs, seed,window_steps)
        networks[name] = net
        torch.save(dict(metadata, architecture=architecture, weights=net.state_dict(),
                        selected_epoch=log['selected_epoch']), out / (name + '.pt'))
        report['models'][name] = dict(log, dev=evaluate(net, dev),
                                      parameters=sum(p.numel() for p in net.parameters()))
        print(name, 'selected epoch', log['selected_epoch'], 'seconds', round(log['seconds'], 2), flush=True)

    # Both checkpoints are frozen before the first test episode is opened.
    test = batch(load_split(dataset, index, 'test'))
    repeat = test['x'][..., -HISTORY_WIDTH:][..., :4]
    report['repeat'] = metrics(repeat, test)
    prevalence = train['returns'][:, 0].mean()
    report['constant_value'] = calibration(torch.full_like(test['returns'], prevalence), test)
    for name, net in networks.items():
        report['models'][name]['test'] = evaluate(net, test)
    baseline = report['repeat']['changes']
    student = report['models']['recurrent']['test']['changes']
    report['beats_repeat_on_changes'] = bool(baseline and student and student['scaled_mae'] < baseline['scaled_mae'])
    (out / 'report.json').write_text(json.dumps(report, indent=2, allow_nan=False))
    print('Held-out changes', student, 'repeat', baseline)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('dataset', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--epochs', type=int, default=60)
    parser.add_argument('--hidden', type=int, default=128)
    parser.add_argument('--seed', type=int, default=73)
    parser.add_argument('--residual-speed', action='store_true',
                        help='Learn a speed change from the last executed request')
    parser.add_argument('--absolute-steering',action='store_true')
    parser.add_argument('--window-steps',type=int,default=0,
                        help='Train on this many batches of masked 48-tick windows per epoch')
    train_models(**vars(parser.parse_args()))
