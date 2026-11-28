# Feature: ai-model-training-pipeline, Property 13
#
# Property 13: Best checkpoint equals the optimum of the observed metric
#   sequence.
#   For any sequence of per-epoch monitored validation metrics, the epoch the
#   trainer records as best (via `EarlyStopper` and the best-checkpoint
#   bookkeeping) corresponds to the optimum of the sequence observed so far
#   (maximum for higher-is-better metrics, minimum for `val_loss`), the recorded
#   best epoch and best metric value match that optimum, and ties are resolved
#   to the FIRST occurrence because a new best is signalled only on STRICT
#   improvement.
#
# Validates: Requirements 6.1, 6.3
# Refer to design.md Property 13.
#
# The class under test (`EarlyStopper`) and its direction helper live in the
# notebook `training_pipeline.ipynb`, Section 6 cell with id
# `sec6-earlystop-checkpoint`. We load it by parsing the notebook JSON and
# exec-ing exactly that cell into a dedicated namespace so the test targets the
# notebook's own implementation (the notebook file is NOT edited by this test).

import json
import os

import pytest

# The target cell imports torch at module top, so skip the whole module
# gracefully when torch is not installed locally (it is available in the
# Colab/CI environment the notebook targets).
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

    Returns the populated namespace dict (containing `EarlyStopper`,
    `_is_lower_better`, etc.). Raises AssertionError if the cell cannot be
    located so a misnamed/moved cell fails loudly.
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
_is_lower_better = _NS["_is_lower_better"]

# One higher-is-better metric and one lower-is-better metric so both optimization
# directions are exercised.
_HIGHER_METRIC = "val_macro_f1"
_LOWER_METRIC = "val_loss"


def _expected_best(values, lower_is_better):
    """Reference optimum with first-occurrence tie-breaking.

    Mirrors strict-improvement semantics: scanning left to right, a later equal
    value never displaces an earlier one, so the FIRST occurrence of the optimum
    wins. Returns (best_epoch, best_value) where best_epoch is the 0-based index
    into `values`.
    """
    best_epoch = 0
    best_value = values[0]
    for i in range(1, len(values)):
        v = values[i]
        if lower_is_better:
            improved = v < best_value
        else:
            improved = v > best_value
        if improved:
            best_value = v
            best_epoch = i
    return best_epoch, best_value


# Finite, well-separated-but-collision-prone metric values: a small integer-ish
# grid guarantees frequent ties so the first-occurrence tie-break is exercised,
# while hypothesis still explores strictly-improving and noisy sequences.
_metric_values = st.floats(
    min_value=-10.0,
    max_value=10.0,
    allow_nan=False,
    allow_infinity=False,
).map(lambda x: round(x, 1))


@settings(max_examples=100, deadline=None)
@given(
    values=st.lists(_metric_values, min_size=1, max_size=30),
    metric=st.sampled_from([_HIGHER_METRIC, _LOWER_METRIC]),
)
def test_best_checkpoint_equals_sequence_optimum(values, metric):
    lower_is_better = _is_lower_better(metric)
    # Sanity: the helper must agree with how we pick the metric direction.
    assert lower_is_better == (metric == _LOWER_METRIC)

    # Use a large patience so early stopping never truncates the sequence; this
    # property is purely about the best-value/best-epoch bookkeeping, which must
    # reflect the optimum of the WHOLE observed sequence.
    stopper = EarlyStopper(patience=len(values) + 10, monitor_metric=metric)

    # Drive the stopper epoch by epoch, tracking which epoch it last reported
    # as a new best. `update` returns True exactly on a strict improvement, so
    # the final `signalled_best_epoch` is the epoch whose checkpoint would be
    # written as the Best_Checkpoint.
    signalled_best_epoch = None
    signalled_best_value = None
    for epoch, value in enumerate(values):
        is_new_best = stopper.update(value, epoch)
        if is_new_best:
            signalled_best_epoch = epoch
            signalled_best_value = value
            # On a signalled best, the stopper's recorded state must match the
            # value/epoch just accepted (Req 6.3: record epoch + metric value).
            assert stopper.best_epoch == epoch
            assert stopper.best_value == pytest.approx(value)
        else:
            # No strict improvement: an equal value must NOT be accepted as a
            # new best, preserving the first occurrence (tie-break).
            assert stopper.best_epoch != epoch

    expected_epoch, expected_value = _expected_best(values, lower_is_better)

    # (Req 6.1 / 6.3) The stopper's recorded best matches the optimum of the
    # observed sequence with first-occurrence tie-breaking...
    assert stopper.best_epoch == expected_epoch
    assert stopper.best_value == pytest.approx(expected_value)

    # ...and the last epoch it signalled as a new best is exactly that optimum,
    # i.e. the Best_Checkpoint that would be saved sits at the true optimum.
    assert signalled_best_epoch == expected_epoch
    assert signalled_best_value == pytest.approx(expected_value)

    # The recorded best value is genuinely the optimum of the sequence.
    if lower_is_better:
        assert stopper.best_value == pytest.approx(min(values))
    else:
        assert stopper.best_value == pytest.approx(max(values))


@settings(max_examples=100, deadline=None)
@given(
    prefix=st.lists(_metric_values, min_size=1, max_size=12),
    optimum_gap=st.floats(min_value=0.5, max_value=5.0),
    tail=st.lists(_metric_values, min_size=0, max_size=12),
    metric=st.sampled_from([_HIGHER_METRIC, _LOWER_METRIC]),
)
def test_ties_resolve_to_first_occurrence(prefix, optimum_gap, tail, metric):
    """A unique optimum value repeated later must stay pinned to its first epoch.

    We construct a sequence containing a clear optimum, then re-insert that SAME
    optimum value again afterwards. Strict-improvement semantics must keep the
    best epoch at the first occurrence.
    """
    lower_is_better = _is_lower_better(metric)

    # Build an optimum strictly beyond everything in prefix/tail.
    pool = prefix + tail
    if lower_is_better:
        optimum = min(pool) - optimum_gap
    else:
        optimum = max(pool) + optimum_gap

    # Sequence: prefix, FIRST optimum, tail, SECOND (duplicate) optimum.
    first_opt_epoch = len(prefix)
    values = list(prefix) + [optimum] + list(tail) + [optimum]

    stopper = EarlyStopper(patience=len(values) + 10, monitor_metric=metric)
    for epoch, value in enumerate(values):
        stopper.update(value, epoch)

    # The duplicate optimum appended last must NOT move the recorded best epoch;
    # it stays at the first occurrence (tie resolved to first; strict improve).
    assert stopper.best_epoch == first_opt_epoch
    assert stopper.best_value == pytest.approx(optimum)
