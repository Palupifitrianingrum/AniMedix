# Feature: ai-model-training-pipeline, Property 8
"""Property-based test for class-weight index alignment.

Property 8: Class-weight index alignment.
    For any label map and train-split class distribution, the computed
    class-weight vector is indexed by class index such that ``class_weights[i]``
    corresponds to the class that ``label2idx`` maps to ``i``. Permuting the
    class ordering permutes the weight vector identically, and the loss function
    consumes this vector without re-ordering.

Validates: Requirements 2.7, 4.3
Refer to design.md -> "Correctness Properties" -> Property 8.

Design / implementation note
----------------------------
Two of the notebook's OWN functions are under test:

  * ``compute_class_weights`` (Section 3, part B3; code cell id
    ``sec3-part-b3-stats``) builds a length-``num_classes`` weight vector from a
    Train_Split DataFrame's ``label_idx`` column, ordered so that
    ``class_weights[i]`` is the weight for the class ``label2idx`` maps to ``i``
    (Req 2.7). It uses sklearn's ``compute_class_weight("balanced")`` and
    scatters the result by class index, giving absent classes a neutral 1.0.

  * ``build_loss``/``FocalLoss`` (Section 5; code cell id ``ea4747f8``) consume
    that vector *as-is* -- no sort, no re-key -- so the per-class weight stays
    aligned to the same label map the data loader uses (Req 4.3). For
    ``loss_type == "weighted_ce"`` the result is
    ``nn.CrossEntropyLoss(weight=class_weights)``, whose ``.weight`` attribute
    must therefore equal the input tensor in the exact same order.

Both functions are *pure* (read no Colab globals), so we load them by parsing
the notebook JSON and exec-ing exactly their defining cells into dedicated
namespaces (the loader pattern used by the sibling property tests). The
notebook file itself is NOT modified by this test (other tasks edit it
concurrently).

Dependencies
------------
``compute_class_weights`` needs sklearn (and pandas to build the synthetic
train frame); ``build_loss``/``FocalLoss`` need torch. Each is guarded with
``pytest.importorskip`` where it is used, so a venv missing torch still runs the
pure index-alignment half and skips only the loss-consumption half. Following
the sibling ``test_property_train_only_norm.py``, a minimal
``sklearn.utils.class_weight`` stub is installed only as a fallback when the
real sklearn is unavailable -- but here ``compute_class_weights`` genuinely
needs the real implementation, so we additionally ``importorskip`` sklearn.
"""

import json
import os
import sys
import types

import numpy as np
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

# compute_class_weights genuinely exercises sklearn's compute_class_weight (not
# just an import), and the synthetic train frames use pandas. Skip gracefully
# if either is absent from the test venv.
pytest.importorskip("sklearn")
pd = pytest.importorskip("pandas")

# --- Locate the notebook and the cells we exec -------------------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_STATS_CELL_ID = "sec3-part-b3-stats"  # defines compute_class_weights
_LOSS_CELL_ID = "ea4747f8"  # defines FocalLoss + build_loss

NUM_CLASSES = 4


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_code_cell_by_id(cells, cell_id):
    for cell in cells:
        if cell.get("id") == cell_id and cell.get("cell_type") == "code":
            return "".join(cell.get("source", []))
    return None


def _install_sklearn_stub():
    """Fallback only: provide a minimal ``sklearn.utils.class_weight`` so the
    stats cell's top-level import line succeeds when the real sklearn is absent.

    This test ``importorskip``s sklearn above, so in practice the real library
    is used; the stub exists purely to mirror the sibling test's loader pattern
    and keep the exec robust. If the stub is ever actually used, its
    ``compute_class_weight`` raises, which would surface as a loud test error
    rather than a silent pass.
    """
    try:  # prefer the real library when available
        import sklearn.utils.class_weight  # noqa: F401

        return
    except Exception:
        pass

    sklearn_mod = sys.modules.setdefault("sklearn", types.ModuleType("sklearn"))
    utils_mod = sys.modules.setdefault(
        "sklearn.utils", types.ModuleType("sklearn.utils")
    )
    cw_mod = types.ModuleType("sklearn.utils.class_weight")

    def compute_class_weight(*_args, **_kwargs):  # pragma: no cover - unused
        raise NotImplementedError(
            "sklearn stub: real compute_class_weight is required for Property 8"
        )

    cw_mod.compute_class_weight = compute_class_weight
    sklearn_mod.utils = utils_mod
    utils_mod.class_weight = cw_mod
    sys.modules["sklearn.utils.class_weight"] = cw_mod


def _load_stats_namespace(notebook_path):
    """Exec the Section 3 part-B3 stats cell; return its namespace."""
    cells = _load_notebook_cells(notebook_path)
    _install_sklearn_stub()

    namespace = {"__name__": "nb_class_weight_align_stats"}
    stats_src = _find_code_cell_by_id(cells, _STATS_CELL_ID)
    assert stats_src is not None, (
        f"Could not find code cell id={_STATS_CELL_ID!r} "
        f"(defining compute_class_weights) in {notebook_path!r}"
    )
    exec(compile(stats_src, f"<{_STATS_CELL_ID}>", "exec"), namespace)
    assert "compute_class_weights" in namespace, (
        "compute_class_weights was not defined by sec3-part-b3-stats"
    )
    return namespace


def _load_loss_namespace(notebook_path):
    """Exec the Section 5 loss-builder cell; return its namespace.

    Only called after torch is confirmed importable, since the cell imports
    torch at top level.
    """
    cells = _load_notebook_cells(notebook_path)
    namespace = {"__name__": "nb_class_weight_align_loss"}
    loss_src = _find_code_cell_by_id(cells, _LOSS_CELL_ID)
    assert loss_src is not None, (
        f"Could not find code cell id={_LOSS_CELL_ID!r} "
        f"(defining build_loss/FocalLoss) in {notebook_path!r}"
    )
    exec(compile(loss_src, f"<{_LOSS_CELL_ID}>", "exec"), namespace)
    assert "build_loss" in namespace and "FocalLoss" in namespace, (
        "build_loss/FocalLoss were not defined by the Section 5 cell"
    )
    return namespace


# Load the pure stats function eagerly (sklearn is present per importorskip).
_STATS_NS = _load_stats_namespace(_NOTEBOOK_PATH)
compute_class_weights = _STATS_NS["compute_class_weights"]


# --- Hypothesis strategies ---------------------------------------------------


@st.composite
def _train_label_indices(draw):
    """Draw a non-empty list of train label indices in [0, NUM_CLASSES).

    At least one example of at least one class must appear so there is a real
    distribution to weight; sklearn's "balanced" scheme needs >=1 present class.
    """
    return draw(
        st.lists(
            st.integers(min_value=0, max_value=NUM_CLASSES - 1),
            min_size=1,
            max_size=40,
        )
    )


@st.composite
def _permutation(draw, n=NUM_CLASSES):
    """Draw a permutation of range(n) as a list perm where perm[old] = new."""
    return draw(st.permutations(list(range(n))))


def _make_train_df(label_indices):
    """Build a minimal Train_Split DataFrame carrying only ``label_idx``."""
    return pd.DataFrame({"label_idx": list(label_indices)})


# --- Property: index alignment of compute_class_weights ----------------------


@settings(max_examples=100, deadline=None)
@given(label_indices=_train_label_indices())
def test_class_weights_indexed_by_class_index(label_indices):
    """``class_weights[i]`` is the weight for class index ``i`` (Req 2.7).

    We verify alignment two ways:
      * length equals NUM_CLASSES (one slot per label-map index), and
      * each present class's slot matches sklearn's independently-computed
        "balanced" weight for that exact class, while absent classes hold the
        neutral 1.0. This confirms the vector is keyed by class index, not by
        sorted-presence order or by frequency rank.
    """
    from sklearn.utils.class_weight import compute_class_weight

    df_train = _make_train_df(label_indices)
    weights = compute_class_weights(df_train, NUM_CLASSES)

    assert len(weights) == NUM_CLASSES

    y = np.asarray(label_indices, dtype=int)
    present = np.unique(y)
    expected_present = compute_class_weight(
        class_weight="balanced", classes=present, y=y
    )
    expected = np.ones(NUM_CLASSES, dtype=float)
    for cls, w in zip(present, expected_present):
        expected[int(cls)] = float(w)

    assert np.allclose(np.asarray(weights, dtype=float), expected), (
        f"weight vector not aligned by class index: {weights} != {expected}"
    )


@settings(max_examples=100, deadline=None)
@given(label_indices=_train_label_indices(), perm=_permutation())
def test_permuting_classes_permutes_weight_vector_identically(label_indices, perm):
    """Relabeling classes by a permutation permutes the weights identically.

    ``perm`` maps old class index -> new class index. If we relabel every train
    row through ``perm`` and recompute, the weight that lived at old index ``i``
    must now live at ``perm[i]`` -- i.e. ``new_weights[perm[i]] == old_weights[i]``
    for every class. This is exactly the "permuting the class ordering permutes
    the weight vector identically" clause of Property 8, and it holds precisely
    because the vector is keyed by class index.
    """
    old_df = _make_train_df(label_indices)
    old_weights = np.asarray(compute_class_weights(old_df, NUM_CLASSES), dtype=float)

    relabeled = [perm[idx] for idx in label_indices]
    new_df = _make_train_df(relabeled)
    new_weights = np.asarray(compute_class_weights(new_df, NUM_CLASSES), dtype=float)

    permuted_old = np.empty(NUM_CLASSES, dtype=float)
    for i in range(NUM_CLASSES):
        permuted_old[perm[i]] = old_weights[i]

    assert np.allclose(new_weights, permuted_old), (
        "weight vector did not permute identically with the class ordering: "
        f"perm={perm} old={old_weights} new={new_weights} "
        f"expected={permuted_old}"
    )


# --- Property: build_loss consumes the weight vector without reordering ------

# torch is a Colab-targeted dependency that may be absent locally. We detect it
# once at import and ``skipif`` only the loss-consumption tests, so the pure
# index-alignment half above still runs when torch is missing. (We skipif at the
# test level rather than importorskip inside the Hypothesis body, so the skip
# happens before any examples are drawn.) The Section 5 cell -- which imports
# torch at top level -- is loaded lazily and cached only when a loss test runs.
try:  # pragma: no cover - presence depends on the venv
    import torch as _torch  # noqa: F401

    _TORCH_AVAILABLE = True
except Exception:  # pragma: no cover
    _TORCH_AVAILABLE = False

_LOSS_CACHE = {}


def _loss_builders():
    """Return (build_loss, FocalLoss) from the Section 5 cell (torch required)."""
    if "ns" not in _LOSS_CACHE:
        _LOSS_CACHE["ns"] = _load_loss_namespace(_NOTEBOOK_PATH)
    ns = _LOSS_CACHE["ns"]
    return ns["build_loss"], ns["FocalLoss"]


@pytest.mark.skipif(not _TORCH_AVAILABLE, reason="torch not installed")
@settings(max_examples=100, deadline=None)
@given(label_indices=_train_label_indices())
def test_weighted_ce_consumes_weights_in_order(label_indices):
    """weighted_ce loss holds the weight tensor in the SAME index order (Req 4.3).

    The weight vector produced by ``compute_class_weights`` is handed to
    ``build_loss`` with ``loss_type="weighted_ce"``; the resulting
    ``CrossEntropyLoss.weight`` must equal the input element-for-element in
    order -- no sort, no re-key -- so ``weight[i]`` stays the weight for class
    index ``i``.
    """
    import torch

    build_loss, _ = _loss_builders()
    df_train = _make_train_df(label_indices)
    class_weights = compute_class_weights(df_train, NUM_CLASSES)

    cfg = {"loss_type": "weighted_ce", "focal_gamma": 2.0}
    loss_fn = build_loss(cfg, class_weights, torch.device("cpu"))

    assert loss_fn.weight is not None
    got = loss_fn.weight.detach().cpu().numpy()
    assert np.allclose(got, np.asarray(class_weights, dtype=float)), (
        f"CrossEntropyLoss.weight reordered the input: {got} != {class_weights}"
    )


@pytest.mark.skipif(not _TORCH_AVAILABLE, reason="torch not installed")
@settings(max_examples=100, deadline=None)
@given(label_indices=_train_label_indices())
def test_focal_loss_consumes_weights_in_order(label_indices):
    """FocalLoss stores the weight buffer in the SAME index order (Req 4.3).

    Same guarantee as weighted_ce but for ``loss_type="focal"``: the per-class
    weight buffer must match the input vector element-for-element in order.
    """
    import torch

    build_loss, FocalLoss = _loss_builders()
    df_train = _make_train_df(label_indices)
    class_weights = compute_class_weights(df_train, NUM_CLASSES)

    cfg = {"loss_type": "focal", "focal_gamma": 2.0}
    loss_fn = build_loss(cfg, class_weights, torch.device("cpu"))

    assert isinstance(loss_fn, FocalLoss)
    assert loss_fn.weight is not None
    got = loss_fn.weight.detach().cpu().numpy()
    assert np.allclose(got, np.asarray(class_weights, dtype=float)), (
        f"FocalLoss.weight reordered the input: {got} != {class_weights}"
    )
