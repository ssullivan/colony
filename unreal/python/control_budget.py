"""Shared target from observation receipt through command issue, in milliseconds."""
import numpy as np

CONTROL_BUDGET_MS = 85


def control_timing(samples):
    """Test the unrounded p95. A tick exactly on the budget is on time."""
    values = np.asarray(samples,dtype=float)
    if values.ndim!=1 or not values.size or not np.isfinite(values).all():
        raise ValueError('Expected a nonempty series of finite control times')
    p95 = float(np.percentile(values,95))
    late = int(np.count_nonzero(values>CONTROL_BUDGET_MS))
    return dict(budget_ms=CONTROL_BUDGET_MS,p95_ms=p95,
                p95_within_budget=p95<=CONTROL_BUDGET_MS,
                over_budget=late,over_budget_pct=100.*late/values.size)
