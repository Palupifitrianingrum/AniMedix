# Feature: ai-model-training-pipeline, Task 9.3
"""Unit tests for loss construction (Section 5 of ``training_pipeline.ipynb``).

These example-based tests pin the construction contract of ``build_loss`` /
``FocalLoss`` and prove both loss options are *class-weight-aware*:

    * Req 4.1 -- ``build_loss`` with ``loss_type == "weighted_ce"`` returns an
      ``nn.CrossEntropyLoss`` whose ``.weight`` equals the provided
      ``class_weights`` tensor (element-for-element, same order).
    * Req 4.2 -- ``build_loss`` with ``loss_type == "focal"`` returns a
      ``FocalLoss`` instance that stores the class weights and actually applies
      them when computing the loss (per-class weighting changes the output).
    * An unknown ``loss_type`` raises ``ValueError``.

Validates: Requirements 4.1, 4.2
Refer to design.md -> Section 5 "Loss Builder" and requirements 4.1/4.2.

Loader pattern
--------------
The functions under test live in the notebook. Following the sibling tests
(e.g. ``test_model_error_contracts.py`` and
``test_property_class_weight_alignment.py``), we load them by parsing the
notebook JSON and exec-ing exactly the Section 5 code cell (id ``ea4747f8``)
into a dedicated namespace. The notebook file is NOT edited by this test.

Offline / CPU
-------------
The Section 5 cell only imports ``torch`` (no model/weight downloads), so these
tests run fully offline on CPU. ``torch`` is a Colab-targeted dependency that
may be absent locally, so the whole module is guarded with
``pytest.importorskip("torch")`` and skips gracefully when torch is missing.
"""

import json
import os

import numpy as np
import pytest

# torch targets the Colab runtime and may be absent locally. Skip the whole
# module gracefully (rather than fail) when it is not installed.
torch = pytest.importorskip("torch")

# --- Load build_loss / FocalLoss from the notebook --------------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
# Section 5 "Loss Builder" code cell defining FocalLoss + build_loss.
_CELL_ID = "ea4747f8"


def _load_cell_namespace(notebook_path, cell_id):
    """Parse the notebook and exec the identified code cell into a namespace.

    Returns the populated namespace dict (containing ``build_loss`` and
    ``FocalLoss``). Raises AssertionError if the cell cannot be located so a
    moved/renamed cell fails loudly instead of silently.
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

    namespace = {"__name__": "sec5_loss_builder"}
    exec(compile(source, f"<{cell_id}>", "exec"), namespace)
    return namespace


_NS = _load_cell_namespace(_NOTEBOOK_PATH, _CELL_ID)
build_loss = _NS["build_loss"]
FocalLoss = _NS["FocalLoss"]

NUM_CLASSES = 4
_DEVICE = torch.device("cpu")  # CPU-only

# A representative imbalanced class-weight vector ordered by class index
# (matching label2idx), e.g. mastitis (minority) carries the largest weight.
_CLASS_WEIGHTS = [0.6, 2.0, 1.0, 5.0]


# --- Req 4.1: weighted_ce is class-weight-aware ------------------------------


def test_weighted_ce_returns_cross_entropy_with_class_weights():
    """weighted_ce -> nn.CrossEntropyLoss whose weight equals class_weights.

    The provided class-weight vector must be stored on the returned loss in the
    exact same index order (no sort, no re-key), so ``weight[i]`` stays the
    weight for class index ``i``. This is what makes the loss class-weight-aware
    (Req 4.1).
    """
    cfg = {"loss_type": "weighted_ce", "focal_gamma": 2.0}
    loss_fn = build_loss(cfg, _CLASS_WEIGHTS, _DEVICE)

    assert isinstance(loss_fn, torch.nn.CrossEntropyLoss), (
        f"weighted_ce must return nn.CrossEntropyLoss, got {type(loss_fn)!r}"
    )
    assert loss_fn.weight is not None, "class weights must be set on the loss"
    got = loss_fn.weight.detach().cpu().numpy()
    assert np.allclose(got, np.asarray(_CLASS_WEIGHTS, dtype=float)), (
        f"CrossEntropyLoss.weight does not equal the provided class_weights: "
        f"{got} != {_CLASS_WEIGHTS}"
    )
    # The weight tensor lives on the requested device.
    assert loss_fn.weight.device.type == _DEVICE.type


# --- Req 4.2: focal loss is class-weight-aware -------------------------------


def test_focal_returns_focal_loss_storing_class_weights():
    """focal -> FocalLoss instance that stores the class weights in order.

    The returned object must be a ``FocalLoss`` whose stored per-class weight
    buffer equals the provided vector element-for-element (Req 4.2).
    """
    cfg = {"loss_type": "focal", "focal_gamma": 2.0}
    loss_fn = build_loss(cfg, _CLASS_WEIGHTS, _DEVICE)

    assert isinstance(loss_fn, FocalLoss), (
        f"focal must return a FocalLoss instance, got {type(loss_fn)!r}"
    )
    assert loss_fn.weight is not None, "class weights must be stored on FocalLoss"
    got = loss_fn.weight.detach().cpu().numpy()
    assert np.allclose(got, np.asarray(_CLASS_WEIGHTS, dtype=float)), (
        f"FocalLoss.weight does not equal the provided class_weights: "
        f"{got} != {_CLASS_WEIGHTS}"
    )


def test_focal_loss_actually_applies_class_weights():
    """FocalLoss applies the per-class weights, not just stores them (Req 4.2).

    With a single example whose target is a heavily-weighted class, the weighted
    FocalLoss must scale that example's contribution by its class weight. We
    compare an unweighted FocalLoss (reduction='none') against the weighted one
    on the same logits/target: the weighted per-example loss equals the
    unweighted loss times the target class's weight. This proves the weights are
    consumed by the loss computation, in the correct index order.
    """
    # One example per class so each target exercises a different weight slot.
    logits = torch.tensor(
        [
            [2.0, 0.5, 0.1, -1.0],
            [0.0, 1.5, -0.5, 0.2],
            [1.0, 1.0, 2.5, 0.0],
            [-0.3, 0.4, 0.1, 3.0],
        ],
        dtype=torch.float32,
    )
    targets = torch.tensor([0, 1, 2, 3], dtype=torch.long)

    gamma = 2.0
    weights = torch.tensor(_CLASS_WEIGHTS, dtype=torch.float32)

    unweighted = FocalLoss(gamma=gamma, weight=None, reduction="none")
    weighted = FocalLoss(gamma=gamma, weight=weights, reduction="none")

    base = unweighted(logits, targets).detach().cpu().numpy()
    scaled = weighted(logits, targets).detach().cpu().numpy()

    # Each example i was weighted by weights[targets[i]].
    expected = base * np.asarray(_CLASS_WEIGHTS, dtype=float)
    assert np.allclose(scaled, expected), (
        f"FocalLoss did not apply per-class weights in index order: "
        f"{scaled} != {expected}"
    )
    # And the weighting is non-trivial (the chosen weights are not all 1.0).
    assert not np.allclose(scaled, base), (
        "weighted focal loss must differ from the unweighted loss"
    )


# --- Unknown loss_type -------------------------------------------------------


def test_unknown_loss_type_raises_value_error():
    """An unknown loss_type raises ValueError and builds no loss object."""
    cfg = {"loss_type": "not_a_real_loss", "focal_gamma": 2.0}
    with pytest.raises(ValueError):
        build_loss(cfg, _CLASS_WEIGHTS, _DEVICE)
