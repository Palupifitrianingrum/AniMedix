# Feature: ai-model-training-pipeline, Property 6
"""Property-based test for train-only normalization invariance.

Property 6: Normalization statistics depend only on the train split.
    For any dataset, the normalization mean/std are a function of the
    train-split images alone: arbitrarily changing or removing val/test rows
    (while leaving train rows fixed) does not change the computed mean/std.

Validates: Requirements 2.8
Refer to design.md -> "Correctness Properties" -> Property 6.

Design / implementation note
----------------------------
The function under test is the notebook's OWN ``compute_mean_std`` (Section 3,
part B3 of ``training_pipeline.ipynb``, code cell id ``sec3-part-b3-stats``).
Per the design it computes per-channel RGB mean/std over a set of image
``paths`` that the caller has already filtered down to the Train_Split alone
(val/test are never passed in). Because the output is a pure function of the
*paths it is handed*, feeding it exactly the train paths means val/test rows
are structurally incapable of affecting the result -- adding, mutating, or
removing non-train images on disk cannot change mean/std as long as the train
paths (and the pixels behind them) stay fixed.

``compute_mean_std`` is a *pure* function (reads no Colab globals), so we load
it by parsing the notebook JSON and exec-ing exactly the ``sec3-part-b3-stats``
cell into a dedicated namespace. That cell also defines ``compute_class_weights``
and therefore imports ``sklearn.utils.class_weight`` at module top; sklearn is
not needed for ``compute_mean_std`` and may be absent from the test venv, so we
inject a tiny stub for ``sklearn.utils.class_weight`` before exec so the import
line succeeds without pulling in the real dependency. The notebook file itself
is NOT modified by this test (other tasks edit it concurrently).

This test needs numpy + Pillow (both present in the dedicated venv).
"""

import json
import os
import sys
import types

import numpy as np
from hypothesis import given, settings
from hypothesis import strategies as st
from PIL import Image

# --- Locate and load the notebook's own compute_mean_std ---------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_STATS_CELL_ID = "sec3-part-b3-stats"
_IMG_SIZE = 32  # small resize target keeps the property fast; shape-agnostic


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_code_cell_by_id(cells, cell_id):
    for cell in cells:
        if cell.get("id") == cell_id and cell.get("cell_type") == "code":
            return "".join(cell.get("source", []))
    return None


def _install_sklearn_stub():
    """Provide a minimal ``sklearn.utils.class_weight`` so the stats cell's
    top-level import succeeds without the real sklearn.

    Only ``compute_class_weight`` is referenced by the cell (inside
    ``compute_class_weights``, which this test never calls), so a stub that
    merely exists is enough to satisfy the import. We only install the stub if
    the real package is not importable, so a venv that *does* ship sklearn uses
    the genuine one.
    """
    try:  # pragma: no cover - prefer the real library when available
        import sklearn.utils.class_weight  # noqa: F401

        return
    except Exception:
        pass

    sklearn_mod = sys.modules.setdefault("sklearn", types.ModuleType("sklearn"))
    utils_mod = sys.modules.setdefault(
        "sklearn.utils", types.ModuleType("sklearn.utils")
    )
    cw_mod = types.ModuleType("sklearn.utils.class_weight")

    def compute_class_weight(*_args, **_kwargs):  # pragma: no cover - unused here
        raise NotImplementedError(
            "sklearn stub: compute_class_weight is not needed for Property 6"
        )

    cw_mod.compute_class_weight = compute_class_weight
    sklearn_mod.utils = utils_mod
    utils_mod.class_weight = cw_mod
    sys.modules["sklearn.utils.class_weight"] = cw_mod


def _load_stats_namespace(notebook_path):
    """Exec the Section 3 part-B3 stats cell and return its namespace.

    Fails loudly (AssertionError) if the cell cannot be located, so a
    moved/renamed cell surfaces immediately instead of silently testing
    nothing.
    """
    cells = _load_notebook_cells(notebook_path)
    _install_sklearn_stub()

    namespace = {"__name__": "nb_train_only_norm"}
    stats_src = _find_code_cell_by_id(cells, _STATS_CELL_ID)
    assert stats_src is not None, (
        f"Could not find code cell id={_STATS_CELL_ID!r} "
        f"(defining compute_mean_std) in {notebook_path!r}"
    )
    exec(compile(stats_src, f"<{_STATS_CELL_ID}>", "exec"), namespace)

    assert "compute_mean_std" in namespace, (
        "compute_mean_std was not defined by sec3-part-b3-stats"
    )
    return namespace


_NS = _load_stats_namespace(_NOTEBOOK_PATH)
compute_mean_std = _NS["compute_mean_std"]


# --- Image generation helpers ------------------------------------------------


def _write_image(path, pixels):
    """Write an RGB PNG at ``path`` from a (H, W, 3) uint8 array."""
    Image.fromarray(pixels, mode="RGB").save(path, format="PNG")


@st.composite
def _rgb_image(draw):
    """Draw a tiny synthetic RGB image as a (H, W, 3) uint8 numpy array."""
    w = draw(st.integers(min_value=1, max_value=8))
    h = draw(st.integers(min_value=1, max_value=8))
    flat = draw(
        st.lists(
            st.integers(min_value=0, max_value=255),
            min_size=w * h * 3,
            max_size=w * h * 3,
        )
    )
    return np.array(flat, dtype=np.uint8).reshape(h, w, 3)


@st.composite
def _dataset(draw):
    """Draw a dataset: >=1 train image and >=0 non-train (val/test) images."""
    train_imgs = draw(st.lists(_rgb_image(), min_size=1, max_size=5))
    other_imgs = draw(st.lists(_rgb_image(), min_size=0, max_size=5))
    return train_imgs, other_imgs


# --- The property ------------------------------------------------------------


@settings(max_examples=100, deadline=None)
@given(data=_dataset())
def test_mean_std_depends_only_on_train_paths(tmp_path_factory, data):
    """Mutating or removing val/test images does not change train mean/std.

    We materialize a train set and a disjoint non-train (val/test) set on disk,
    compute mean/std over the train paths, then (a) overwrite every non-train
    image with different pixels and (b) delete all non-train images -- each time
    recomputing over the SAME train paths. The statistics must be byte-for-byte
    identical, because ``compute_mean_std`` is a pure function of the train
    paths it is given (Property 6).
    """
    train_imgs, other_imgs = data
    tmp_dir = tmp_path_factory.mktemp("train_only_norm")

    train_paths = []
    for i, pix in enumerate(train_imgs):
        p = os.path.join(tmp_dir, f"train_{i}.png")
        _write_image(p, pix)
        train_paths.append(p)

    other_paths = []
    for i, pix in enumerate(other_imgs):
        p = os.path.join(tmp_dir, f"other_{i}.png")
        _write_image(p, pix)
        other_paths.append(p)

    # Baseline: statistics over the train split only.
    base_mean, base_std = compute_mean_std(train_paths, _IMG_SIZE)

    # (a) Arbitrarily CHANGE every val/test image, leaving train paths fixed.
    for p in other_paths:
        # Flip to a constant-but-different image so pixels definitely differ.
        _write_image(p, np.full((5, 5, 3), 123, dtype=np.uint8))
    changed_mean, changed_std = compute_mean_std(train_paths, _IMG_SIZE)

    # (b) REMOVE every val/test image entirely.
    for p in other_paths:
        os.remove(p)
    removed_mean, removed_std = compute_mean_std(train_paths, _IMG_SIZE)

    assert changed_mean == base_mean and changed_std == base_std, (
        "mean/std changed after mutating val/test images: "
        f"{base_mean}/{base_std} -> {changed_mean}/{changed_std}"
    )
    assert removed_mean == base_mean and removed_std == base_std, (
        "mean/std changed after removing val/test images: "
        f"{base_mean}/{base_std} -> {removed_mean}/{removed_std}"
    )


@settings(max_examples=50, deadline=None)
@given(data=_dataset())
def test_mean_std_is_deterministic_over_same_train_paths(tmp_path_factory, data):
    """Recomputing over the identical train paths yields identical mean/std.

    Supports Property 6: the statistic is a deterministic function of the train
    paths, so there is a stable value for val/test changes to be invariant
    against in the first place.
    """
    train_imgs, _ = data
    tmp_dir = tmp_path_factory.mktemp("train_only_norm_det")

    train_paths = []
    for i, pix in enumerate(train_imgs):
        p = os.path.join(tmp_dir, f"train_{i}.png")
        _write_image(p, pix)
        train_paths.append(p)

    first_mean, first_std = compute_mean_std(train_paths, _IMG_SIZE)
    second_mean, second_std = compute_mean_std(train_paths, _IMG_SIZE)

    assert first_mean == second_mean and first_std == second_std
