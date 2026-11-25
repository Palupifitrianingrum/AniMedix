# Feature: ai-model-training-pipeline, Property 12
#
# Property 12: Learning-rate schedule shape (warmup then cosine).
#   The LR multiplier produced by `build_scheduler` rises (non-decreasing)
#   during the warmup period to its peak (~base_lr), then follows a
#   non-increasing cosine decay afterward; the multiplier stays within [0, 1]
#   so the scheduled LR stays within [0, base_lr] at every step.
#
# Validates: Requirements 5.7
# Refer to design.md Property 12.
#
# The function under test (`build_scheduler`) lives in the notebook
# `training_pipeline.ipynb`, Section 6 cell with id
# `sec6-freeze-unfreeze-scheduler`. We load it by parsing the notebook JSON and
# exec-ing exactly that cell into a dedicated namespace so the test targets the
# notebook's own implementation (the notebook file is NOT edited by this test).

import json
import os

import pytest

# Skip the whole module gracefully when torch is not installed locally (it is
# available in the Colab/CI environment the notebook targets).
torch = pytest.importorskip("torch")

from hypothesis import given, settings
from hypothesis import strategies as st

# --- Resolve paths -----------------------------------------------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_CELL_ID = "sec6-freeze-unfreeze-scheduler"


def _load_cell_namespace(notebook_path, cell_id):
    """Parse the notebook and exec the identified code cell into a namespace.

    Returns the populated namespace dict (containing `build_scheduler`, etc.).
    Raises AssertionError if the cell cannot be located so a misnamed/moved
    cell fails loudly.
    """
    with open(notebook_path, "r", encoding="utf-8") as fh:
        nb = json.load(fh)

    source = None
    for cell in nb.get("cells", []):
        if cell.get("id") == cell_id and cell.get("cell_type") == "code":
            source = "".join(cell.get("source", []))
            break

    assert source is not None, (
        f"Could not find code cell id={cell_id!r} in {notebook_path!r}"
    )

    namespace = {"__name__": "sec6_freeze_unfreeze"}
    exec(compile(source, f"<{cell_id}>", "exec"), namespace)
    return namespace


_NS = _load_cell_namespace(_NOTEBOOK_PATH, _CELL_ID)
build_scheduler = _NS["build_scheduler"]

# Numerical slack for float comparisons (warmup linear + cosine arithmetic).
_EPS = 1e-9


def _make_optimizer(base_lr):
    """Create a trivial SGD optimizer with a single parameter at a known LR."""
    param = torch.nn.Parameter(torch.zeros(1))
    return torch.optim.SGD([param], lr=base_lr)


def _collect_lrs(base_lr, warmup_epochs, total_epochs, steps_per_epoch):
    """Build the scheduler and record the LR at every optimizer step.

    Returns (lrs, warmup_steps) where `lrs[i]` is the LR in effect at step `i`
    (step 0 is the LR applied at construction, before the first `.step()`).
    """
    optimizer = _make_optimizer(base_lr)
    scheduler = build_scheduler(
        optimizer, warmup_epochs, total_epochs, steps_per_epoch
    )

    # Mirror build_scheduler's own clamping so expectations line up with the
    # notebook's internal step math.
    w_epochs = max(0, int(warmup_epochs))
    t_epochs = max(1, int(total_epochs))
    s_per_epoch = max(1, int(steps_per_epoch))
    total_steps = t_epochs * s_per_epoch
    warmup_steps = min(w_epochs * s_per_epoch, total_steps)

    lrs = []
    for _ in range(total_steps):
        lrs.append(scheduler.get_last_lr()[0])
        optimizer.step()  # no-op update; keeps PyTorch happy before scheduler
        scheduler.step()
    return lrs, warmup_steps


@settings(max_examples=100, deadline=None)
@given(
    base_lr=st.floats(min_value=1e-4, max_value=1.0),
    warmup_epochs=st.integers(min_value=0, max_value=5),
    extra_epochs=st.integers(min_value=1, max_value=8),
    steps_per_epoch=st.integers(min_value=1, max_value=6),
)
def test_lr_schedule_shape(base_lr, warmup_epochs, extra_epochs, steps_per_epoch):
    # Ensure total_epochs >= warmup_epochs + 1 so there is at least one decay
    # epoch, exercising both phases of the schedule.
    total_epochs = warmup_epochs + extra_epochs

    lrs, warmup_steps = _collect_lrs(
        base_lr, warmup_epochs, total_epochs, steps_per_epoch
    )

    assert lrs, "scheduler must produce at least one step"

    tol = base_lr * 1e-6 + _EPS

    # (c) LR stays within [0, base_lr] at every step.
    for i, lr in enumerate(lrs):
        assert lr >= -tol, f"step {i}: lr {lr!r} dropped below 0"
        assert lr <= base_lr + tol, (
            f"step {i}: lr {lr!r} exceeded base_lr {base_lr!r}"
        )

    # (a) During warmup the LR is non-decreasing and reaches ~base_lr at the
    #     end of the warmup period (last warmup step).
    if warmup_steps > 0:
        for i in range(1, warmup_steps):
            assert lrs[i] >= lrs[i - 1] - tol, (
                f"warmup not non-decreasing at step {i}: "
                f"{lrs[i - 1]!r} -> {lrs[i]!r}"
            )
        peak = lrs[warmup_steps - 1]
        assert abs(peak - base_lr) <= tol, (
            f"warmup end lr {peak!r} should reach base_lr {base_lr!r}"
        )

    # (b) After warmup the LR is non-increasing (cosine decay).
    for i in range(warmup_steps + 1, len(lrs)):
        assert lrs[i] <= lrs[i - 1] + tol, (
            f"post-warmup not non-increasing at step {i}: "
            f"{lrs[i - 1]!r} -> {lrs[i]!r}"
        )
