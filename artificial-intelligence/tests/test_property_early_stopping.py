# Feature: ai-model-training-pipeline, Property 14
#
# Property 14: Early stopping triggers exactly at patience exhaustion.
#   For any sequence of monitored metrics and patience `p`, early stopping
#   halts training at the first point where `p` consecutive epochs show no
#   (strict) improvement, and never halts before that point.
#
# Validates: Requirements 6.2
# Refer to design.md Property 14.
#
# The class under test (`EarlyStopper`) lives in the notebook
# `training_pipeline.ipynb`, Section 6 cell with id `sec6-earlystop-checkpoint`.
# We load it by parsing the notebook JSON and exec-ing exactly that cell into a
# dedicated namespace so the test targets the notebook's own implementation
# (the notebook file is NOT edited by this test). That cell imports `torch`
# (for the checkpoint helpers), so we importorskip torch to stay graceful on
# machines without the heavy deps installed.

import json
import os

import pytest

# The notebook cell imports torch at module scope (for the checkpoint helpers),
# so the cell cannot be exec-ed without it. Skip gracefully when absent; torch
# is available in the Colab/CI environment the notebook targets.
pytest.importorskip("torch")

from hypothesis import given, settings
from hypothesis import strategies as st

# --- Resolve paths -----------------------------------------------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_CELL_ID = "sec6-earlystop-checkpoint"


def _load_cell_namespace(notebook_path, cell_id):
    """Parse the notebook and exec the identified code cell into a namespace.

    Returns the populated namespace dict (containing `EarlyStopper`, etc.).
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

    namespace = {"__name__": "sec6_earlystop_checkpoint"}
    exec(compile(source, f"<{cell_id}>", "exec"), namespace)
    return namespace


_NS = _load_cell_namespace(_NOTEBOOK_PATH, _CELL_ID)
EarlyStopper = _NS["EarlyStopper"]


# --- Independent oracle -------------------------------------------------------


def _oracle_first_stop_index(values, patience, lower_is_better):
    """Return the 1-based epoch index at which stopping should FIRST fire.

    Mirrors the strict-improvement + consecutive-non-improvement contract
    without reusing the implementation: track the running best and count
    consecutive non-improving epochs; stopping triggers the first time that
    count reaches `patience`. The first value is always an improvement (no best
    yet). Returns None if the run never reaches `patience` non-improvements.
    """
    best = None
    bad = 0
    for i, v in enumerate(values):
        v = float(v)
        if best is None:
            improved = True
        elif lower_is_better:
            improved = v < best
        else:
            improved = v > best
        if improved:
            best = v
            bad = 0
        else:
            bad += 1
        # patience == 0 means should_stop is True immediately (0 >= 0), even
        # from the very first (improving) epoch.
        if bad >= patience:
            return i + 1
    return None


# --- Strategies ---------------------------------------------------------------

# Coarse float grid so sequences realistically contain repeats (ties are NOT
# improvements) and clear ups/downs, exercising both the improve-reset and
# non-improve-increment paths.
_metric_values = st.lists(
    st.floats(min_value=0.0, max_value=1.0, allow_nan=False, allow_infinity=False).map(
        lambda x: round(x, 2)
    ),
    min_size=1,
    max_size=25,
)

_HIGHER_METRIC = "val_macro_f1"
_LOWER_METRIC = "val_loss"


@settings(max_examples=100, deadline=None)
@given(
    values=_metric_values,
    patience=st.integers(min_value=0, max_value=8),
    monitor_metric=st.sampled_from([_HIGHER_METRIC, _LOWER_METRIC]),
)
def test_early_stopping_triggers_exactly_at_patience(values, patience, monitor_metric):
    lower_is_better = monitor_metric == _LOWER_METRIC
    expected_stop_at = _oracle_first_stop_index(values, patience, lower_is_better)

    stopper = EarlyStopper(patience=patience, monitor_metric=monitor_metric)

    first_stop_at = None
    for i, v in enumerate(values):
        stopper.update(v, epoch=i)
        if stopper.should_stop:
            # Record the FIRST epoch (1-based) at which stopping fires, but
            # keep feeding the sequence so we can assert it never fires early
            # relative to the oracle on earlier epochs.
            if first_stop_at is None:
                first_stop_at = i + 1
                # Everything before this epoch must NOT have stopped (checked
                # implicitly: first_stop_at was None until now).
                break

    assert first_stop_at == expected_stop_at, (
        f"stop fired at epoch {first_stop_at} but oracle expected "
        f"{expected_stop_at} (patience={patience}, "
        f"lower_is_better={lower_is_better}, values={values})"
    )


@settings(max_examples=100, deadline=None)
@given(
    monitor_metric=st.sampled_from([_HIGHER_METRIC, _LOWER_METRIC]),
    patience=st.integers(min_value=1, max_value=6),
    improving_prefix=st.integers(min_value=0, max_value=5),
)
def test_stop_fires_at_exact_count_of_consecutive_non_improvements(
    monitor_metric, patience, improving_prefix
):
    """Construct a sequence with a strictly-improving prefix followed by a run
    of non-improving (tie) epochs, and assert stopping fires on exactly the
    `patience`-th consecutive non-improving epoch — not before, not after.
    """
    lower_is_better = monitor_metric == _LOWER_METRIC

    # Build a strictly-improving prefix in the correct direction.
    if lower_is_better:
        prefix = [1.0 - 0.1 * k for k in range(improving_prefix + 1)]
    else:
        prefix = [0.1 * k for k in range(improving_prefix + 1)]
    # The last prefix value is the best; follow with ties (non-improvements).
    plateau_value = prefix[-1]
    non_improving = [plateau_value] * patience  # exactly `patience` ties
    values = prefix + non_improving

    stopper = EarlyStopper(patience=patience, monitor_metric=monitor_metric)

    stop_epochs = []
    for i, v in enumerate(values):
        stopper.update(v, epoch=i)
        stop_epochs.append(stopper.should_stop)

    # Index of the last improving (best) epoch, 0-based.
    best_idx = len(prefix) - 1
    # The patience-th consecutive non-improvement is at best_idx + patience.
    expected_stop_idx = best_idx + patience

    # Not before: no stop up to and including (expected - 1).
    for i in range(expected_stop_idx):
        assert stop_epochs[i] is False, (
            f"stopped early at epoch {i}; expected first stop at "
            f"{expected_stop_idx} (patience={patience})"
        )
    # Fires exactly at the patience-th consecutive non-improvement.
    assert stop_epochs[expected_stop_idx] is True, (
        f"did not stop at the patience-th non-improving epoch "
        f"{expected_stop_idx} (patience={patience})"
    )
