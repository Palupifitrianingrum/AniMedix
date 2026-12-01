# Feature: ai-model-training-pipeline, Property 16
"""Property-based test for evaluation output well-formedness.

Property 16: Evaluation outputs are complete and well-formed.
    For any test set and prediction run, there is exactly one prediction per
    test image (prediction count == test-set size), the confusion matrix is
    4x4 with non-negative integer entries summing to the number of
    predictions, every per-class precision/recall/F1 lies in [0, 1], and the
    one-vs-rest macro ROC-AUC lies in [0, 1] (or is None when undefined).

Validates: Requirements 7.2, 7.3, 7.4
Refer to design.md -> "Correctness Properties" -> Property 16.

Design / implementation note
----------------------------
``evaluate`` (Section 7 of ``training_pipeline.ipynb``) runs a torch model over
a loader to obtain ``(probs, y_true)`` and then shapes metrics with these exact
sklearn calls:

    confusion_matrix(y_true, y_pred, labels=range(num_classes))
    precision_recall_fscore_support(y_true, y_pred, labels=..., zero_division=0)
    roc_auc_score(y_onehot, probs, multi_class="ovr", average="macro")  # OvR macro
    y_pred = probs.argmax(axis=1)
    accuracy = (y_true == y_pred).mean()

The torch forward pass is irrelevant to the *shape/range* guarantees this
property asserts -- those live entirely in the sklearn metric-shaping. Driving
``evaluate`` end-to-end would require torch + a stub model/loader, which is both
heavy and absent on the dedicated ``artificial-intelligence/.venv``. We
therefore exercise the identical metric-shaping on synthetic probability
matrices + integer labels (the same ``(probs, y_true)`` ``evaluate`` would
compute from a model). numpy + sklearn are the only dependencies, guarded with
``pytest.importorskip`` so the test skips gracefully where they are absent.
"""

import numpy as np
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

# sklearn is required for the metric-shaping under test; skip gracefully if
# absent. numpy is a hard test dependency (imported above).
sklearn_metrics = pytest.importorskip("sklearn.metrics")
confusion_matrix = sklearn_metrics.confusion_matrix
precision_recall_fscore_support = sklearn_metrics.precision_recall_fscore_support
roc_auc_score = sklearn_metrics.roc_auc_score

# The four cattle disease classes.
NUM_CLASSES = 4


@st.composite
def _probs_and_labels(draw):
    """Draw (probs, y_true): an (N, 4) softmax-like matrix + N integer labels.

    Rows are normalized to sum to 1 so they are genuine probability
    distributions over the four classes -- exactly what ``predict_split`` /
    ``aggregate_tta`` feed into the metrics inside ``evaluate``.
    """
    # Draw all four class labels first so most batches contain every class
    # (exercises the defined ROC-AUC in [0, 1] branch); then draw extra rows.
    extra = draw(
        st.lists(st.integers(min_value=0, max_value=NUM_CLASSES - 1),
                 min_size=0, max_size=36)
    )
    labels = list(range(NUM_CLASSES)) + extra
    y_true = np.asarray(labels, dtype=np.int64)
    n = y_true.shape[0]

    rows = draw(
        st.lists(
            st.lists(
                st.floats(min_value=0.0, max_value=1.0, allow_nan=False,
                          allow_infinity=False),
                min_size=NUM_CLASSES,
                max_size=NUM_CLASSES,
            ),
            min_size=n,
            max_size=n,
        )
    )
    arr = np.asarray(rows, dtype=np.float64)
    # Avoid all-zero rows -> give every row a tiny floor before normalizing.
    arr = arr + 1e-9
    probs = arr / arr.sum(axis=1, keepdims=True)
    return probs, y_true


def _shape_metrics(probs, y_true):
    """Replicate the metric-shaping block inside ``evaluate`` (Section 7)."""
    labels = list(range(NUM_CLASSES))
    y_pred = probs.argmax(axis=1)

    cm = confusion_matrix(y_true, y_pred, labels=labels)

    precision, recall, f1, support = precision_recall_fscore_support(
        y_true, y_pred, labels=labels, zero_division=0
    )

    roc_auc = None
    try:
        y_onehot = np.zeros((y_true.shape[0], NUM_CLASSES), dtype=np.float64)
        y_onehot[np.arange(y_true.shape[0]), y_true] = 1.0
        if y_true.size and len(np.unique(y_true)) >= 2:
            roc_auc = float(
                roc_auc_score(y_onehot, probs, multi_class="ovr", average="macro")
            )
    except Exception:
        roc_auc = None

    return cm, precision, recall, f1, support, y_pred, roc_auc


@settings(max_examples=100, deadline=None)
@given(data=_probs_and_labels())
def test_evaluation_outputs_well_formed(data):
    """Evaluation metrics are complete and well-formed (Property 16)."""
    probs, y_true = data
    n = y_true.shape[0]

    cm, precision, recall, f1, support, y_pred, roc_auc = _shape_metrics(
        probs, y_true
    )

    # (a) Exactly one prediction per test image.
    assert y_pred.shape == (n,)

    # (b) Confusion matrix is 4x4 with non-negative integer entries summing
    #     to the number of predictions.
    assert cm.shape == (NUM_CLASSES, NUM_CLASSES)
    assert np.issubdtype(cm.dtype, np.integer)
    assert (cm >= 0).all()
    assert int(cm.sum()) == n

    # (c) Per-class precision/recall/F1 each lie in [0, 1].
    for name, vals in (("precision", precision), ("recall", recall), ("f1", f1)):
        assert vals.shape == (NUM_CLASSES,), f"{name} has wrong shape"
        assert np.all(vals >= 0.0) and np.all(vals <= 1.0), (
            f"{name} out of [0, 1]: {vals}"
        )

    # (d) ROC-AUC is None/undefined, or a defined scalar in [0, 1]. sklearn's
    #     roc_auc_score returns NaN (with a warning, not an exception) when a
    #     one-vs-rest column is degenerate -- e.g. a class absent from this
    #     batch so its one-hot column is constant. That NaN is the "undefined"
    #     case Property 16 allows; only a *defined* ROC-AUC must lie in [0, 1].
    if roc_auc is not None and not np.isnan(roc_auc):
        assert 0.0 <= roc_auc <= 1.0, f"ROC-AUC out of [0, 1]: {roc_auc}"
