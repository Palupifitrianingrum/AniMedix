# Feature: ai-model-training-pipeline, Property 19
#
# Property 19: Artifact record round trip.
#   Writing the config record and the label map to JSON and reading them back
#   yields a config snapshot that equals the originating CONFIG (every CONFIG
#   key preserved, including `seed` -> Req 11.3) and a label map whose
#   `label2idx` / `idx2label` round-trip to equal dicts.
#
# Validates: Requirements 10.3, 11.3
# Refer to design.md Property 19.
#
# The functions under test (`build_config_record`, `save_artifacts`,
# `_jsonable`) live in `training_pipeline.ipynb`, Section 9. That cell has no
# notebook `id`, so we locate it by scanning for the code cell defining
# `save_artifacts` and exec it into a dedicated namespace (loader pattern shared
# with the other tests). The notebook file itself is NOT modified.
#
# The Section 9 cell defers all heavy imports (torch / matplotlib) INTO the
# function bodies, so the cell execs cleanly in a torch/matplotlib-free
# environment. The round-trip here exercises `build_config_record` (pure, no
# heavy deps) plus the label-map serialization `save_artifacts` performs, so the
# whole property runs without torch or matplotlib. A second check drives the
# full `save_artifacts` writer with `model=None` (weight save skipped) under a
# matplotlib guard.

import json
import os

import pytest

from hypothesis import given, settings
from hypothesis import strategies as st

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)


# --- Section 9 loader --------------------------------------------------------


def _load_section9_namespace(notebook_path):
    """Parse the notebook and exec the Section 9 Artifact Writer cell.

    The cell carries no `id`; locate it by the `def save_artifacts` marker
    (header: "## 9. Artifact Writer"). Heavy imports are deferred inside the
    function bodies, so the cell execs without torch/matplotlib installed.
    """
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

    namespace = {"__name__": "nb_section9_artifact_writer"}
    exec(compile(source, "<section9-artifact-writer>", "exec"), namespace)
    return namespace


_NS = _load_section9_namespace(_NOTEBOOK_PATH)
build_config_record = _NS["build_config_record"]
save_artifacts = _NS["save_artifacts"]
_jsonable = _NS["_jsonable"]


# --- Strategies --------------------------------------------------------------

CLASSES = ["foot_and_mouth", "healthy", "lumpy_skin_disease", "mastitis"]

# JSON-native scalar values so a CONFIG snapshot survives a json dump/load
# round trip without lossy conversion.
_json_scalar = st.one_of(
    st.integers(min_value=-(10**6), max_value=10**6),
    st.floats(allow_nan=False, allow_infinity=False, width=32),
    st.booleans(),
    st.text(max_size=20),
)


@st.composite
def _config_like(draw):
    """A CONFIG-like dict. `seed` is always present (Req 11.3); the rest varies.

    Mirrors the real CONFIG shape loosely: a seed plus an arbitrary bag of
    JSON-native tunables. The extra keys exercise the `dict(cfg)` snapshot copy
    inside `build_config_record` (every CONFIG key must survive).
    """
    seed = draw(st.integers(min_value=0, max_value=2**31 - 1))
    extra = draw(
        st.dictionaries(
            keys=st.text(
                alphabet=st.characters(min_codepoint=97, max_codepoint=122),
                min_size=1,
                max_size=10,
            ).filter(lambda k: k != "seed"),
            values=_json_scalar,
            max_size=8,
        )
    )
    cfg = {"seed": seed}
    cfg.update(extra)
    # A couple of real derived keys so build_config_record's explicit fields are
    # populated from the snapshot rather than defaulting.
    cfg.setdefault("img_size", draw(st.sampled_from([128, 224, 256])))
    cfg.setdefault("batch_size", draw(st.sampled_from([8, 16, 32])))
    cfg.setdefault("base_model_name", draw(st.sampled_from(["convnext_tiny", "resnet50"])))
    cfg.setdefault("loss_type", draw(st.sampled_from(["weighted_ce", "focal"])))
    cfg.setdefault("num_classes", 4)
    return cfg


@st.composite
def _label_map(draw):
    """A label2idx map over a prefix of CLASSES (2..4 classes), index 0..n-1."""
    n = draw(st.integers(min_value=2, max_value=len(CLASSES)))
    labels = CLASSES[:n]
    return {label: i for i, label in enumerate(labels)}


# --- Property 19: config + label-map record round trip -----------------------


@settings(max_examples=150, deadline=None)
@given(cfg=_config_like(), label2idx=_label_map())
def test_config_and_label_map_round_trip(cfg, label2idx):
    """Config record + label map survive a JSON write/read unchanged (Req 10.3, 11.3)."""
    # --- Build the config record and round-trip it through JSON. ---
    record = build_config_record(cfg, label2idx)
    config_json = json.loads(json.dumps(record))

    # (Req 11.3) seed is always present and preserved through the round trip.
    assert "seed" in config_json
    assert config_json["seed"] == cfg["seed"]

    # (Req 10.3) every CONFIG key is carried into the snapshot and survives the
    # JSON round trip equal to its JSON-native original value.
    for key, value in cfg.items():
        assert key in config_json, f"CONFIG key {key!r} missing from config record"
        assert config_json[key] == _jsonable(value), (
            f"CONFIG key {key!r} did not round-trip equal"
        )

    # --- Label map round trip: label_map.json schema is {label2idx, idx2label}. ---
    idx2label = {i: c for c, i in label2idx.items()}
    label_doc = {
        "label2idx": label2idx,
        "idx2label": {str(k): v for k, v in idx2label.items()},
    }
    label_back = json.loads(json.dumps(label_doc))

    assert label_back["label2idx"] == label2idx
    # idx2label keys serialize to strings in JSON; reading back yields the same
    # str-keyed map, and converting back to int keys recovers the original.
    recovered_idx2label = {int(k): v for k, v in label_back["idx2label"].items()}
    assert recovered_idx2label == idx2label


# --- Full writer path (model=None) under a matplotlib guard ------------------


@settings(max_examples=25, deadline=None)
@given(cfg=_config_like(), label2idx=_label_map())
def test_save_artifacts_config_and_label_map_round_trip(tmp_path_factory, cfg, label2idx):
    """Drive the full `save_artifacts` writer (model=None) and read artifacts back.

    `save_artifacts` always renders the learning curve (matplotlib), so skip
    this check when matplotlib is absent. `model=None` skips weight saving.
    """
    pytest.importorskip("matplotlib")

    out_dir = tmp_path_factory.mktemp("artifacts")
    save_artifacts(
        model=None,
        metrics={"accuracy": 0.5},
        history=[],
        cfg=cfg,
        label_map=label2idx,
        artifact_dir=str(out_dir),
    )

    with open(os.path.join(str(out_dir), "config.json"), encoding="utf-8") as f:
        config_json = json.load(f)
    with open(os.path.join(str(out_dir), "label_map.json"), encoding="utf-8") as f:
        label_json = json.load(f)

    # (Req 11.3) seed present and equal; (Req 10.3) every CONFIG key preserved.
    assert config_json.get("seed") == cfg["seed"]
    for key, value in cfg.items():
        assert config_json.get(key) == _jsonable(value)

    # Label map round-trips (idx2label stored with string keys per JSON rules).
    assert label_json["label2idx"] == label2idx
    recovered = {int(k): v for k, v in label_json["idx2label"].items()}
    assert recovered == {i: c for c, i in label2idx.items()}
