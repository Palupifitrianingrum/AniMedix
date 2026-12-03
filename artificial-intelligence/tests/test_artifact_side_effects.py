"""Example-based tests for Artifact Writer side effects.

Task 14.3 (Section 9 Artifact Writer). Verifies ``save_artifacts`` writes the
expected files into the artifact directory:

  * ``metrics.json``                       (Req 10.2)
  * ``history.json`` + ``learning_curve.png``  (Req 10.5)
  * ``config.json`` (with the ``seed`` field) + ``label_map.json``
                                            (Req 10.3, 11.3)
  * ``best_model.pt`` is written only when a model is passed; ``model=None``
    skips the weight save (Req 10.1).

Validates: Requirements 10.1, 10.2, 10.5

Design / implementation note
----------------------------
The function under test is the notebook's OWN ``save_artifacts`` (Section 9 of
``training_pipeline.ipynb``). That cell has no notebook ``id``, so we locate it
by scanning for the code cell defining ``save_artifacts`` and exec it into a
dedicated namespace (loader pattern shared with the other tests). The notebook
file itself is NOT modified.

The Section 9 cell defers heavy imports (torch / matplotlib) into the function
bodies, so the cell execs cleanly without those libraries installed. Each test
guards its backing library with ``pytest.importorskip`` so it skips gracefully
where the dependency is absent (the dedicated ``artificial-intelligence/.venv``
ships neither matplotlib nor torch):
  * the learning-curve plot assertion needs matplotlib;
  * the ``best_model.pt`` weight-save assertion needs torch.
"""

import json
import os

import pytest

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)

CLASSES = ["foot_and_mouth", "healthy", "lumpy_skin_disease", "mastitis"]
LABEL2IDX = {c: i for i, c in enumerate(CLASSES)}

# A realistic (but tiny) CONFIG snapshot. `seed` must survive into config.json
# (Req 11.3).
CONFIG = {
    "seed": 42,
    "img_size": 224,
    "batch_size": 32,
    "base_model_name": "convnext_tiny",
    "num_classes": 4,
    "loss_type": "weighted_ce",
}

METRICS = {
    "accuracy": 0.9,
    "roc_auc_ovr_macro": 0.95,
    "per_class": {
        c: {"precision": 0.9, "recall": 0.9, "f1": 0.9} for c in CLASSES
    },
    "confusion_matrix": [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]],
    "tta_enabled": False,
}

HISTORY = [
    {
        "epoch": 1,
        "phase": 1,
        "train_loss": 1.2,
        "val_loss": 1.1,
        "val_macro_f1": 0.4,
        "val_accuracy": 0.5,
        "lr": 1e-3,
    },
    {
        "epoch": 2,
        "phase": 2,
        "train_loss": 0.6,
        "val_loss": 0.7,
        "val_macro_f1": 0.8,
        "val_accuracy": 0.85,
        "lr": 1e-4,
    },
]


# --- Section 9 loader --------------------------------------------------------


def _load_section9_namespace(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        nb = json.load(fh)

    source = None
    for cell in nb.get("cells", []):
        if cell.get("cell_type") != "code":
            continue
        src = "".join(cell.get("source", []))
        if "def save_artifacts" in src:
            source = src
            break

    assert source is not None, (
        "Could not find the Section 9 code cell defining save_artifacts in "
        f"{notebook_path!r}"
    )

    namespace = {"__name__": "nb_section9_side_effects"}
    exec(compile(source, "<section9-artifact-writer>", "exec"), namespace)
    return namespace


_NS = _load_section9_namespace(_NOTEBOOK_PATH)
save_artifacts = _NS["save_artifacts"]


# --- Req 10.2 / 10.3 / 10.4 / 11.3: JSON artifacts (no matplotlib/torch) -----


def test_metrics_config_label_map_written_without_model(tmp_path):
    """metrics.json, config.json (+seed) and label_map.json are written.

    These do not require matplotlib/torch at write time, but save_artifacts
    also renders learning_curve.png, so guard the whole call with matplotlib.
    `model=None` -> no best_model.pt (Req 10.1).
    """
    pytest.importorskip("matplotlib")

    written = save_artifacts(
        model=None,
        metrics=METRICS,
        history=HISTORY,
        cfg=CONFIG,
        label_map=LABEL2IDX,
        artifact_dir=str(tmp_path),
    )

    # (Req 10.2) metrics.json present and parseable with our metric content.
    metrics_path = os.path.join(str(tmp_path), "metrics.json")
    assert os.path.isfile(metrics_path)
    with open(metrics_path, encoding="utf-8") as f:
        metrics_back = json.load(f)
    assert metrics_back["accuracy"] == pytest.approx(0.9)

    # (Req 10.3, 11.3) config.json present and includes the seed field.
    config_path = os.path.join(str(tmp_path), "config.json")
    assert os.path.isfile(config_path)
    with open(config_path, encoding="utf-8") as f:
        config_back = json.load(f)
    assert config_back.get("seed") == CONFIG["seed"]

    # label_map.json present with the expected schema.
    label_map_path = os.path.join(str(tmp_path), "label_map.json")
    assert os.path.isfile(label_map_path)
    with open(label_map_path, encoding="utf-8") as f:
        label_back = json.load(f)
    assert label_back["label2idx"] == LABEL2IDX

    # (Req 10.1) model=None skips the weight save: no best_model.pt written.
    assert "best_model" not in written
    assert not os.path.exists(os.path.join(str(tmp_path), "best_model.pt"))


# --- Req 10.5: history.json + learning_curve.png -----------------------------


def test_history_and_learning_curve_written(tmp_path):
    """history.json and learning_curve.png are both written (Req 10.5)."""
    pytest.importorskip("matplotlib")  # learning curve plot backend.

    save_artifacts(
        model=None,
        metrics=METRICS,
        history=HISTORY,
        cfg=CONFIG,
        label_map=LABEL2IDX,
        artifact_dir=str(tmp_path),
    )

    history_path = os.path.join(str(tmp_path), "history.json")
    assert os.path.isfile(history_path)
    with open(history_path, encoding="utf-8") as f:
        history_back = json.load(f)
    assert len(history_back) == len(HISTORY)
    assert history_back[0]["epoch"] == 1

    curve_path = os.path.join(str(tmp_path), "learning_curve.png")
    assert os.path.isfile(curve_path), "learning_curve.png was not written"
    assert os.path.getsize(curve_path) > 0, "learning_curve.png is empty"


# --- Req 10.1: best_model.pt is written when a model is passed ---------------


def test_best_model_weights_written_with_model(tmp_path):
    """Passing a tiny model saves best_model.pt with the best weights (Req 10.1)."""
    torch = pytest.importorskip("torch")
    pytest.importorskip("matplotlib")  # save_artifacts also renders the curve.

    import torch.nn as nn

    model = nn.Linear(4, CONFIG["num_classes"])

    written = save_artifacts(
        model=model,
        metrics=METRICS,
        history=HISTORY,
        cfg=CONFIG,
        label_map=LABEL2IDX,
        artifact_dir=str(tmp_path),
    )

    best_path = os.path.join(str(tmp_path), "best_model.pt")
    assert os.path.isfile(best_path), "best_model.pt was not written"
    assert written.get("best_model") == best_path

    # The checkpoint record carries the model weights + alignment metadata.
    record = torch.load(best_path, map_location="cpu", weights_only=False)
    assert "model_state_dict" in record
    assert record["num_classes"] == CONFIG["num_classes"]
    assert record["label2idx"] == LABEL2IDX
