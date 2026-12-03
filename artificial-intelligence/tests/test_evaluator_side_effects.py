"""Example-based tests for Evaluator side effects + TTA-disabled determinism.

Task 12.4 (Section 7 Evaluator). Two behaviours:

  * Confusion-matrix plot is written to the artifact dir (Req 7.5): call
    ``_save_confusion_matrix_plot`` with a synthetic 4x4 matrix targeting a tmp
    dir and assert the PNG file exists.
  * TTA-disabled determinism (Req 8.3): with ``use_tta`` disabled, two
    predictions over the same input are identical. ``predict_split`` is a
    single deterministic forward pass over an eval loader (no augmentation);
    ``tta_variants(x)[0]`` is identity, so the deterministic path equals one
    forward pass. We verify by running ``predict_split`` twice over the same
    fixed loader (eval mode, no grad) and asserting byte-for-byte identical
    probabilities.

Validates: Requirements 7.5, 8.3

Design / implementation note
----------------------------
The functions under test are the notebook's OWN ``_save_confusion_matrix_plot``,
``predict_split``, and ``tta_variants`` (Section 7 of
``training_pipeline.ipynb``). The Section 7 cell has no notebook ``id`` so we
locate it by scanning for the code cell defining ``aggregate_tta`` and exec it
into a dedicated namespace (loader pattern shared with the other tests). The
notebook file itself is NOT modified.

Dependencies are guarded with ``pytest.importorskip`` so each test skips
gracefully where its backing library is absent (e.g. the dedicated
``artificial-intelligence/.venv`` ships neither matplotlib nor torch):
  * the plot test needs matplotlib (Agg backend, headless-safe);
  * the determinism test needs torch.
"""

import json
import os
import sys
import types

import numpy as np
import pytest

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)

NUM_CLASSES = 4
CLASS_NAMES = ["foot_and_mouth", "healthy", "lumpy_skin_disease", "mastitis"]


# --- Section 7 loader --------------------------------------------------------


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_section7_source(cells):
    for cell in cells:
        if cell.get("cell_type") != "code":
            continue
        src = "".join(cell.get("source", []))
        if "def aggregate_tta" in src:
            return src
    return None


def _make_torch_stub():
    """Minimal torch stub for exec-time symbols when real torch is absent.

    Only used to DEFINE the cell's functions; tests that actually CALL torch
    paths importorskip real torch, so the stub never runs their bodies.
    """

    def no_grad(*_args, **_kwargs):
        def decorator(fn):
            return fn
        return decorator

    torch_stub = types.ModuleType("torch")
    torch_stub.no_grad = no_grad
    nn_mod = types.ModuleType("torch.nn")
    functional_mod = types.ModuleType("torch.nn.functional")
    nn_mod.functional = functional_mod
    torch_stub.nn = nn_mod
    return torch_stub, nn_mod, functional_mod


def _load_section7_namespace(notebook_path):
    cells = _load_notebook_cells(notebook_path)
    src = _find_section7_source(cells)
    assert src is not None, (
        "Could not find the Section 7 code cell defining aggregate_tta in "
        f"{notebook_path!r}"
    )

    injected = []
    if "torch" not in sys.modules:
        torch_stub, nn_mod, functional_mod = _make_torch_stub()
        sys.modules["torch"] = torch_stub
        sys.modules["torch.nn"] = nn_mod
        sys.modules["torch.nn.functional"] = functional_mod
        injected = ["torch", "torch.nn", "torch.nn.functional"]
    try:
        namespace = {"__name__": "nb_section7_side_effects"}
        exec(compile(src, "<section7-evaluator>", "exec"), namespace)
    finally:
        for name in injected:
            sys.modules.pop(name, None)
    return namespace


_NS = _load_section7_namespace(_NOTEBOOK_PATH)


# --- Req 7.5: confusion-matrix plot is written to the artifact dir -----------


def test_confusion_matrix_plot_is_written(tmp_path):
    """``_save_confusion_matrix_plot`` writes a PNG into the artifact dir (Req 7.5)."""
    pytest.importorskip("matplotlib")  # plot backend; skip if absent.

    save_cm = _NS["_save_confusion_matrix_plot"]

    # A synthetic 4x4 confusion matrix (non-negative integer counts).
    cm = np.array(
        [
            [5, 1, 0, 0],
            [0, 7, 1, 0],
            [1, 0, 6, 1],
            [0, 0, 2, 4],
        ],
        dtype=int,
    )
    out_path = os.path.join(str(tmp_path), "confusion_matrix.png")

    returned = save_cm(cm, CLASS_NAMES, out_path)

    assert returned == out_path
    assert os.path.isfile(out_path), "confusion matrix PNG was not written"
    assert os.path.getsize(out_path) > 0, "confusion matrix PNG is empty"


# --- Req 8.3: TTA-disabled produces a single deterministic prediction --------


class _StubModel:
    """A tiny deterministic torch module: a fixed linear projection of the
    mean-pooled input to NUM_CLASSES logits. No randomness, so two forward
    passes over the same input are identical."""

    def __init__(self, torch):
        self._torch = torch
        g = torch.Generator().manual_seed(0)
        self._w = torch.randn(NUM_CLASSES, 3, generator=g)
        self.training = False

    def eval(self):
        self.training = False
        return self

    def train(self, mode=True):
        self.training = mode
        return self

    def to(self, *_a, **_k):
        return self

    def __call__(self, x):
        # x: (B, 3, H, W) -> mean over spatial dims -> (B, 3) -> logits (B, 4)
        pooled = x.mean(dim=(2, 3))
        return pooled @ self._w.t()


def test_tta_disabled_prediction_is_deterministic():
    """With TTA disabled, repeated predictions over the same input match (Req 8.3)."""
    torch = pytest.importorskip("torch")

    predict_split = _NS["predict_split"]
    tta_variants = _NS["tta_variants"]

    # A fixed, non-shuffled eval "loader": a list of (images, targets) batches.
    torch.manual_seed(0)
    images = torch.randn(3, 3, 16, 16)
    targets = torch.tensor([0, 1, 2])
    loader = [(images, targets)]

    model = _StubModel(torch)
    device = torch.device("cpu")

    probs1, y1 = predict_split(model, loader, device)
    probs2, y2 = predict_split(model, loader, device)

    # Two deterministic prediction runs over the same input are identical.
    assert np.array_equal(probs1, probs2), "predict_split was not deterministic"
    assert np.array_equal(y1, y2)

    # The deterministic path corresponds to a single forward pass: tta_variants'
    # first variant is identity, so the no-TTA path == variant[0].
    first_variant = tta_variants(images[0])[0]
    assert torch.equal(first_variant, images[0]), (
        "tta_variants[0] must be identity (the single deterministic path)"
    )
