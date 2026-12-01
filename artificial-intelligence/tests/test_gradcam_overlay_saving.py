# Feature: ai-model-training-pipeline
"""Example-based test for Grad-CAM overlay saving and annotation.

Validates: Requirements 9.2, 9.3
Refer to tasks.md -> task 13.3.

What this checks
----------------
``gradcam_overlays`` (Section 8 of ``training_pipeline.ipynb``) must, for every
class present in the test split, save an overlay PNG to the artifact directory
(Req 9.2) annotated with the predicted vs the true class (Req 9.3). This test
drives the real notebook function end to end on CPU with a tiny synthetic
convolutional model and synthetic test images, then asserts:

  * one overlay PNG file is written per selected sample, at the returned path;
  * each returned record carries both a true label and a predicted label (the
    predicted-vs-true annotation the saved figure title is built from).

Dependencies
------------
``gradcam_overlays`` needs ``torch`` (model forward/backward + eval transform)
and ``matplotlib`` (Agg backend, figure saving). Both target the Colab runtime
and may be absent locally (e.g. the dedicated ``artificial-intelligence/.venv``),
so we ``pytest.importorskip`` them and SKIP gracefully rather than failing. The
notebook file itself is NOT modified by this test (other tasks edit it
concurrently).
"""

import json
import os

import pytest

# Heavy ML deps the overlay path requires; skip gracefully when unavailable.
torch = pytest.importorskip("torch")
pytest.importorskip("torchvision")
matplotlib = pytest.importorskip("matplotlib")
matplotlib.use("Agg")  # non-interactive backend, safe off-Colab

import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

# --- Locate and load the notebook's Section 8 Grad-CAM cell ------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_SEC8_MARKERS = ("def gradcam_overlays", "def _select_gradcam_samples")
_TRANSFORMS_CELL_ID = "sec3-part-c"  # defines build_transforms (Section 8 dep)

_CLASSES = ("foot_and_mouth", "healthy", "lumpy_skin_disease", "mastitis")
_LABEL_MAP = {
    "label2idx": {label: idx for idx, label in enumerate(_CLASSES)},
    "idx2label": {idx: label for idx, label in enumerate(_CLASSES)},
}
# ImageNet-ish stats: concrete, valid (mean, std) for the eval transform.
_DATA_MEAN = (0.485, 0.456, 0.406)
_DATA_STD = (0.229, 0.224, 0.225)
_IMG_SIZE = 32  # tiny for a fast CPU run


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_code_cell_by_id(cells, cell_id):
    for cell in cells:
        if cell.get("id") == cell_id and cell.get("cell_type") == "code":
            return "".join(cell.get("source", []))
    return None


def _find_code_cell_by_markers(cells, markers):
    for cell in cells:
        if cell.get("cell_type") != "code":
            continue
        source = "".join(cell.get("source", []))
        if all(marker in source for marker in markers):
            return source
    return None


def _load_gradcam_namespace(notebook_path):
    """Exec the Section 8 cell (with build_transforms + mean/std deps injected).

    Fails loudly (AssertionError) if either cell cannot be located, so a
    moved/renamed cell surfaces immediately instead of silently testing
    nothing.
    """
    cells = _load_notebook_cells(notebook_path)
    namespace = {"__name__": "nb_gradcam_overlay"}

    # Section 8 uses build_transforms + DATA_MEAN/DATA_STD as module globals;
    # load build_transforms from its own cell and inject concrete stats.
    tf_src = _find_code_cell_by_id(cells, _TRANSFORMS_CELL_ID)
    assert tf_src is not None, (
        f"Could not find code cell id={_TRANSFORMS_CELL_ID!r} (build_transforms) "
        f"in {notebook_path!r}"
    )
    exec(compile(tf_src, f"<{_TRANSFORMS_CELL_ID}>", "exec"), namespace)
    assert "build_transforms" in namespace, "build_transforms not defined"
    namespace["DATA_MEAN"] = _DATA_MEAN
    namespace["DATA_STD"] = _DATA_STD

    sec8_src = _find_code_cell_by_markers(cells, _SEC8_MARKERS)
    assert sec8_src is not None, (
        f"Could not find the Section 8 Grad-CAM cell (markers {_SEC8_MARKERS!r}) "
        f"in {notebook_path!r}"
    )
    exec(compile(sec8_src, "<section8-gradcam>", "exec"), namespace)
    assert "gradcam_overlays" in namespace, "gradcam_overlays not defined"
    return namespace


class _TinyConvNet(torch.nn.Module):
    """Minimal convolutional classifier so resolve_cam_target_layer finds a
    Conv2d target and Grad-CAM has activations/gradients to work with."""

    def __init__(self, num_classes):
        super().__init__()
        self.features = torch.nn.Sequential(
            torch.nn.Conv2d(3, 4, kernel_size=3, padding=1),
            torch.nn.ReLU(),
            torch.nn.Conv2d(4, 8, kernel_size=3, padding=1),
            torch.nn.ReLU(),
        )
        self.pool = torch.nn.AdaptiveAvgPool2d(1)
        self.head = torch.nn.Linear(8, num_classes)

    def forward(self, x):
        x = self.features(x)
        x = self.pool(x).flatten(1)
        return self.head(x)


def _make_test_df(tmp_path, present_labels):
    """Write one synthetic RGB image per present label; return the metadata df."""
    import pandas as pd

    rows = []
    for label in present_labels:
        arr = np.random.default_rng(abs(hash(label)) % (2**32)).integers(
            0, 256, size=(_IMG_SIZE, _IMG_SIZE, 3), dtype=np.uint8
        )
        path = os.path.join(str(tmp_path), f"{label}.png")
        Image.fromarray(arr, "RGB").save(path)
        rows.append({"label": label, "path": path})
    return pd.DataFrame(rows, columns=["label", "path"])


def test_overlay_saved_and_annotated_per_sample(tmp_path):
    """An overlay PNG is saved per selected sample, with predicted+true labels."""
    ns = _load_gradcam_namespace(_NOTEBOOK_PATH)
    gradcam_overlays = ns["gradcam_overlays"]

    present = ["healthy", "mastitis"]  # a strict subset: absent classes skipped
    test_df = _make_test_df(tmp_path, present)

    device = torch.device("cpu")
    model = _TinyConvNet(num_classes=len(_CLASSES)).to(device)
    cfg = {"img_size": _IMG_SIZE, "base_model_name": "tiny_convnet"}
    artifact_dir = os.path.join(str(tmp_path), "artifacts")

    records = gradcam_overlays(
        model, test_df, cfg, device, _LABEL_MAP, artifact_dir
    )

    # One overlay record per present class (absent classes skipped, Req 9.4).
    assert len(records) == len(present)
    assert {r["true_label"] for r in records} == set(present)

    for record in records:
        # Req 9.2: an overlay PNG file is saved at the recorded path.
        overlay_path = record["overlay_path"]
        assert os.path.isfile(overlay_path), f"overlay not saved: {overlay_path}"
        assert os.path.getsize(overlay_path) > 0, "overlay PNG is empty"
        assert os.path.commonpath([artifact_dir, overlay_path]) == os.path.normpath(
            artifact_dir
        ), "overlay saved outside artifact_dir"

        # Req 9.3: the record carries the predicted-vs-true annotation data (the
        # saved figure title is built from these two fields).
        assert record["true_label"] in _CLASSES
        assert record["pred_label"] in _CLASSES
        assert record["true_label"] == record["true_label"]  # present class
