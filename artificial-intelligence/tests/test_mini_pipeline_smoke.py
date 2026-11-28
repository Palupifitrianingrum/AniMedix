# Feature: ai-model-training-pipeline — mini-pipeline CPU smoke test (Task 15.2)
"""Mocked CPU mini-pipeline integration / smoke test.

This is the end-to-end *wiring* regression guard for the single-notebook
deliverable (``artificial-intelligence/training_pipeline.ipynb``). It threads
the notebook's OWN functions together on a tiny synthetic dataset, entirely on
CPU, with the Kaggle download mocked out (we operate directly on a synthetic
data root — ``download_dataset`` / ``verify_dataset`` are never called), and a
*tiny* model built with ``pretrained=False`` so nothing touches the network.

Flow exercised (sections 3→4→5→6→7→8→9):

    build_metadata
      → analyze_image (per file)
      → cluster_near_duplicates
      → clean_metadata
      → make_splits
      → compute_class_weights
      → compute_mean_std
      → build_transforms / build_dataloaders
      → build_model (pretrained=False)
      → build_loss
      → train_model (1 epoch phase 1 + 1 epoch phase 2)
      → evaluate (TTA off)
      → gradcam_overlays
      → save_artifacts

and asserts the whole thing runs on CPU *without code changes* and emits every
expected artifact: ``best_model.pt``, ``metrics.json``, ``config.json``,
``label_map.json``, ``history.json``, ``learning_curve.png``, plus the
confusion-matrix PNG and at least one Grad-CAM overlay.

Validates: Requirements 11.1, 11.2 (determinism/reproducibility end-to-end) and
general integration (1.11, 5.4, 5.5, 5.8).

Local vs Colab/CI
-----------------
The whole module is guarded with ``pytest.importorskip`` for the heavy
dependencies (torch, timm, sklearn, matplotlib, PIL). On the dedicated
``artificial-intelligence/.venv`` several of these are intentionally absent, so
this test SKIPS gracefully there — that is acceptable and expected locally. It
runs for real in Colab / CI where the full stack is installed.

The notebook file itself is treated as read-only: functions are exec-ed via the
companion harness (Task 15.1); nothing here edits the ``.ipynb``.
"""

import os

import pytest

# --- Dependency guards: skip the whole module if the real stack is absent ----
# These exercise REAL torch/timm/sklearn/matplotlib/PIL (torch_stub=False), so
# every backing library must be importable or the module skips cleanly.
torch = pytest.importorskip("torch")
pytest.importorskip("timm")
pytest.importorskip("sklearn")
pytest.importorskip("matplotlib")
pytest.importorskip("PIL")
pytest.importorskip("torchvision")  # build_transforms/CattleDataset need it
pytest.importorskip("numpy")
pytest.importorskip("pandas")

import numpy as np  # noqa: E402  (import after the guards above)
from PIL import Image  # noqa: E402

import notebook_harness as nh  # noqa: E402  (companion harness, Task 15.1)

# matplotlib must stay headless; the notebook sets Agg internally, but set it
# here too in case something imports pyplot before those cells run.
import matplotlib  # noqa: E402

matplotlib.use("Agg")


# ---------------------------------------------------------------------------
# Synthetic dataset builder
# ---------------------------------------------------------------------------

# A tiny timm model that builds fast with pretrained=False and stays CPU-cheap.
# resnet18 is a safe, universally-available timm id; the Grad-CAM target-layer
# resolver falls back to its last Conv2d.
_TINY_MODEL = "resnet18"

# Folder names chosen so find_data_root sees both 'healthy' and 'lumpy', and
# infer_label maps every folder to a distinct one of the four classes.
_CLASS_FOLDERS = {
    "foot_and_mouth": "foot_and_mouth",
    "healthy": "healthy",
    "lumpy_skin_disease": "lumpy_skin_disease",
    "mastitis": "mastitis",
}

# Images per class. make_splits uses two-stage StratifiedGroupKFold
# (n_splits=7 then 6) keyed on group_id, so each class needs enough DISTINCT
# near-duplicate groups to populate train/val/test. Distinct random images give
# one group per image; 8 per class (32 total) comfortably satisfies both folds
# while staying tiny/fast.
_IMAGES_PER_CLASS = 8
# On-disk image side. Must be >= the reduced CONFIG min_side (set to 16 below)
# so clean_metadata keeps every synthetic image; stays small for speed.
_IMG_PX = 32


def _build_synthetic_dataset(root, seed=1234):
    """Create a tiny on-disk dataset with the expected folder structure.

    Writes ``_IMAGES_PER_CLASS`` visually-distinct random-noise PNGs per class
    under ``root/<class_folder>/`` so that:
      * ``find_data_root`` finds a dir containing 'healthy' and 'lumpy';
      * ``infer_label`` maps each folder to exactly one class;
      * each image is its own near-duplicate group (distinct dHashes).
    Returns the data root path (the same ``root``).
    """
    rng = np.random.default_rng(seed)
    for class_name, folder in _CLASS_FOLDERS.items():
        class_dir = os.path.join(root, folder)
        os.makedirs(class_dir, exist_ok=True)
        for i in range(_IMAGES_PER_CLASS):
            # Distinct, non-degenerate noise so verify() passes, min_side is met,
            # and dHashes differ (one near-dup group per image).
            arr = rng.integers(0, 256, size=(_IMG_PX, _IMG_PX, 3), dtype=np.uint8)
            img = Image.fromarray(arr, mode="RGB")
            img.save(os.path.join(class_dir, f"{class_name}_{i:02d}.png"))
    return root


def _reduced_config(base_cfg, artifact_dir):
    """Return a reduced copy of the notebook CONFIG for a fast CPU run."""
    cfg = dict(base_cfg)  # never mutate the notebook's CONFIG object
    cfg.update(
        {
            "img_size": 32,
            "min_side": 16,            # keep tiny synthetic images (default 64)
            "near_dup_threshold": 2,   # tighter: each distinct noise img = own group
            "batch_size": 2,
            "num_workers": 0,          # single-process: deterministic + fast
            "phase1_epochs": 1,
            "phase2_epochs": 1,
            "warmup_epochs": 0,
            "early_stopping_patience": 1,
            "use_tta": False,          # single deterministic prediction path
            "use_weighted_sampler": False,
            "base_model_name": _TINY_MODEL,
            "loss_type": "weighted_ce",
            "pin_memory": False,
            "artifact_dir": artifact_dir,
        }
    )
    return cfg


# ---------------------------------------------------------------------------
# The smoke test
# ---------------------------------------------------------------------------


def test_mini_pipeline_cpu_smoke(tmp_path, monkeypatch):
    """End-to-end CPU wiring: preprocess → build → train → eval → gradcam → save.

    Proves the notebook's sections wire together and emit all artifacts on CPU
    with a tiny synthetic dataset, no Kaggle download, and a pretrained=False
    model. Also lightly checks split determinism (Req 11.1) by running the
    seeded split twice and asserting identical membership.
    """
    import timm  # real timm (guarded above)

    # --- Load the notebook's own functions into one namespace (Task 15.1) ----
    # Real torch is present, so torch_stub=False. Section 0 (CONFIG/CLASSES/
    # label2idx/idx2label) is always prepended by load_pipeline_namespace.
    ns = nh.load_pipeline_namespace(
        sections=[
            "section3",  # preprocessing: discovery→analyze→dedup→split→stats→loaders
            "section4",  # build_model
            "section5",  # build_loss / FocalLoss
            "section6",  # trainer (two-phase)
            "section7",  # evaluate / TTA
            "section8",  # gradcam_overlays
            "section9",  # save_artifacts
        ],
        torch_stub=False,
    )

    CONFIG = ns["CONFIG"]
    CLASSES = ns["CLASSES"]
    label2idx = ns["label2idx"]
    idx2label = ns["idx2label"]

    # --- Mock Kaggle entirely: operate directly on a synthetic data root ------
    download_root = tmp_path / "data"
    download_root.mkdir()
    _build_synthetic_dataset(str(download_root))

    artifact_dir = str(tmp_path / "artifacts")
    cfg = _reduced_config(CONFIG, artifact_dir)
    device = torch.device("cpu")

    # Deterministic run (Req 11.1/11.2). set_seed lives in Section 1; it's not
    # loaded here, so seed torch directly for reproducibility of this smoke run.
    torch.manual_seed(cfg["seed"])

    # --- 1) Discovery + metadata (Section 3 part A) --------------------------
    data_root = ns["find_data_root"](str(download_root))
    df = ns["build_metadata"](data_root)
    assert len(df) == _IMAGES_PER_CLASS * len(_CLASS_FOLDERS)
    # Totality: every row carries exactly one of the four classes.
    assert set(df["label"]).issubset(set(CLASSES))

    # --- 2) Per-image analysis (Section 3 part A cont.) ----------------------
    analyze_image = ns["analyze_image"]
    analyses = [analyze_image(p) for p in df["path"]]
    for key in ("ok", "md5", "width", "height", "dhash"):
        df[key] = [a[key] for a in analyses]
    assert df["ok"].all(), "all synthetic images should pass integrity"

    # --- 3) Near-duplicate clustering → group_id (Section 3 part B) ----------
    df["group_id"] = ns["cluster_near_duplicates"](
        list(df["dhash"]), cfg["near_dup_threshold"]
    )

    # --- 4) Cleaning (Section 3 part B) --------------------------------------
    df_clean = ns["clean_metadata"](df, cfg["min_side"])
    # Distinct noise images: nothing corrupt/undersized/duplicate is dropped.
    assert len(df_clean) == len(df)

    # --- 5) Group-aware split (Section 3 part B2), checked for determinism ----
    make_splits = ns["make_splits"]
    df_split = make_splits(df_clean, cfg["seed"])
    df_split2 = make_splits(df_clean, cfg["seed"])
    # Req 11.1: same data + same seed → identical split membership.
    assert list(df_split["split"]) == list(df_split2["split"]), (
        "seeded split membership must be deterministic"
    )
    present = set(df_split["split"].unique())
    assert {"train", "val", "test"}.issubset(present), (
        f"expected all three splits populated, got {present}"
    )

    train_df = df_split[df_split["split"] == "train"]
    test_df = df_split[df_split["split"] == "test"]

    # --- 6) Train-only class weights + normalization stats (Section 3 B3) -----
    class_weights = ns["compute_class_weights"](train_df, cfg["num_classes"])
    assert len(class_weights) == cfg["num_classes"]
    mean, std = ns["compute_mean_std"](list(train_df["path"]), cfg["img_size"])
    assert len(mean) == 3 and len(std) == 3

    # --- 7) Dataloaders (Section 3 part C) -----------------------------------
    loaders = ns["build_dataloaders"](df_split, cfg, mean, std)
    assert loaders["train"] is not None
    assert loaders["val"] is not None
    assert loaders["test"] is not None

    # --- 8) Build model with pretrained=False (monkeypatch timm) -------------
    # build_model hardcodes pretrained=True; force False so no weights are
    # fetched over the network. We wrap the REAL timm.create_model used by the
    # notebook cell (it imports the same timm module object).
    _real_create_model = timm.create_model

    def _create_model_no_pretrained(name, *args, **kwargs):
        kwargs["pretrained"] = False
        return _real_create_model(name, *args, **kwargs)

    monkeypatch.setattr(timm, "create_model", _create_model_no_pretrained)

    model = ns["build_model"](cfg["base_model_name"], cfg["num_classes"], device)
    # Classifier head emits exactly num_classes logits. Run the sanity forward
    # in eval mode so a batch-size-1 probe doesn't trip BatchNorm (which rejects
    # single-sample batches in training mode).
    model.eval()
    with torch.no_grad():
        dummy = torch.randn(1, 3, cfg["img_size"], cfg["img_size"])
        logits = model(dummy)
    assert tuple(logits.shape) == (1, cfg["num_classes"])

    # --- 9) Loss (Section 5) --------------------------------------------------
    loss_fn = ns["build_loss"](cfg, class_weights, device)

    # --- 10) Train: one epoch per phase (Section 6) --------------------------
    ckpt_path = os.path.join(artifact_dir, "best_model.pt")
    os.makedirs(artifact_dir, exist_ok=True)
    trained_model, train_out = ns["train_model"](
        model, loaders, loss_fn, cfg, device,
        label2idx=label2idx, ckpt_path=ckpt_path,
    )
    history = train_out["history"]
    # phase1_epochs + phase2_epochs = 1 + 1 epochs recorded.
    assert len(history) == cfg["phase1_epochs"] + cfg["phase2_epochs"]
    phases = {row["phase"] for row in history}
    assert phases == {1, 2}, f"both phases should run, got {phases}"
    for row in history:
        for key in ("epoch", "phase", "train_loss", "val_loss",
                    "val_macro_f1", "val_accuracy", "lr"):
            assert key in row

    # --- 11) Evaluate with TTA OFF (Section 7) -------------------------------
    label_map = {"label2idx": label2idx, "idx2label": idx2label}
    metrics = ns["evaluate"](
        trained_model, test_df, cfg, device, label2idx, artifact_dir,
        test_loader=loaders["test"],
    )
    assert metrics["tta_enabled"] is False
    assert metrics["num_samples"] == len(test_df)
    assert "per_class" in metrics and len(metrics["per_class"]) == cfg["num_classes"]
    cm = np.asarray(metrics["confusion_matrix"])
    assert cm.shape == (cfg["num_classes"], cfg["num_classes"])
    # Confusion-matrix PNG was written as a side effect.
    assert os.path.isfile(metrics["confusion_matrix_path"])

    # --- 12) Grad-CAM overlays (Section 8) -----------------------------------
    # gradcam_overlays references module globals DATA_MEAN/DATA_STD; inject the
    # train-split stats computed above so the eval transform matches evaluation.
    ns["DATA_MEAN"] = mean
    ns["DATA_STD"] = std
    cam_records = ns["gradcam_overlays"](
        trained_model, test_df, cfg, device, label_map, artifact_dir
    )
    assert len(cam_records) >= 1, "expected at least one Grad-CAM overlay"
    for rec in cam_records:
        assert os.path.isfile(rec["overlay_path"])
        assert rec["pred_label"] in CLASSES
        assert rec["true_label"] in CLASSES

    # --- 13) Save artifacts (Section 9) --------------------------------------
    split_sizes = {
        "train": int((df_split["split"] == "train").sum()),
        "val": int((df_split["split"] == "val").sum()),
        "test": int((df_split["split"] == "test").sum()),
    }
    written = ns["save_artifacts"](
        trained_model, metrics, history, cfg, label_map, artifact_dir,
        mean=mean, std=std, class_weights=class_weights, split_sizes=split_sizes,
    )

    # --- 14) Assert every expected artifact exists ---------------------------
    expected_files = [
        "best_model.pt",
        "metrics.json",
        "config.json",
        "label_map.json",
        "history.json",
        "learning_curve.png",
        "confusion_matrix.png",
    ]
    for name in expected_files:
        path = os.path.join(artifact_dir, name)
        assert os.path.isfile(path), f"missing artifact: {name}"
        assert os.path.getsize(path) > 0, f"empty artifact: {name}"

    # At least one Grad-CAM overlay PNG landed in the artifact dir.
    overlays = [
        f for f in os.listdir(artifact_dir)
        if f.startswith("gradcam_") and f.endswith(".png")
    ]
    assert overlays, "no Grad-CAM overlay PNG written to artifact dir"

    # The writer's returned manifest points at real files.
    for key in ("best_model", "metrics", "config", "label_map", "history",
                "learning_curve"):
        assert os.path.isfile(written[key])

    # config.json must carry the seed (Req 11.3) for reproducibility.
    import json

    with open(written["config"], "r", encoding="utf-8") as fh:
        config_record = json.load(fh)
    assert config_record.get("seed") == cfg["seed"]
    assert config_record.get("split_sizes") == split_sizes
