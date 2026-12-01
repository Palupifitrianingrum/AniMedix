# Feature: ai-model-training-pipeline, Property 15
#
# Property 15: Checkpoint save/load round trip.
#   Saving a checkpoint (weights + epoch + metric value + config + label map)
#   and loading it back restores the same model weights and the same recorded
#   metadata (epoch, monitor_metric, monitor_value, base_model_name,
#   num_classes, label2idx). Loading restores the saved weights even after
#   arbitrary intervening weight changes to the target model.
#
# Validates: Requirements 6.4
# Refer to design.md Property 15.
#
# The functions under test (`save_best_checkpoint`, `load_best_checkpoint`)
# live in the notebook `training_pipeline.ipynb`, Section 6 cell with id
# `sec6-earlystop-checkpoint`. We load them by parsing the notebook JSON and
# exec-ing exactly that cell into a dedicated namespace so the test targets the
# notebook's own implementation (the notebook file is NOT edited by this test).

import json
import os

import pytest

# The target cell imports torch at module top (the checkpoint helpers call
# torch.save/torch.load), so skip the whole module gracefully when torch is not
# installed locally (it is available in the Colab/CI environment the notebook
# targets).
pytest.importorskip("torch")

import torch
import torch.nn as nn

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

    Returns the populated namespace dict (containing `save_best_checkpoint`,
    `load_best_checkpoint`, etc.). Raises AssertionError if the cell cannot be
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
save_best_checkpoint = _NS["save_best_checkpoint"]
load_best_checkpoint = _NS["load_best_checkpoint"]


# --- Model under test --------------------------------------------------------


class _TinyNet(nn.Module):
    """A minimal module with a couple of learnable layers.

    Small enough that torch.save/load is cheap, but has >1 parameter tensor
    (weights + biases across two layers plus a BatchNorm with running buffers)
    so the state-dict round trip is non-trivial.
    """

    def __init__(self, in_features, hidden, num_classes):
        super().__init__()
        self.fc1 = nn.Linear(in_features, hidden)
        self.bn = nn.BatchNorm1d(hidden)
        self.fc2 = nn.Linear(hidden, num_classes)

    def forward(self, x):  # pragma: no cover - not exercised by this property
        return self.fc2(self.bn(torch.relu(self.fc1(x))))


def _randomize_params(model):
    """Overwrite every parameter and buffer in-place with fresh random values.

    Used to prove that loading the checkpoint truly restores the saved weights
    rather than leaving the target model's pre-existing weights untouched.
    """
    with torch.no_grad():
        for p in model.parameters():
            p.copy_(torch.randn_like(p))
        for b in model.buffers():
            if b.dtype.is_floating_point:
                b.copy_(torch.randn_like(b))


def _state_dicts_equal(sd_a, sd_b):
    """True iff two state dicts have identical keys and element-wise equal tensors."""
    if set(sd_a.keys()) != set(sd_b.keys()):
        return False
    for key in sd_a:
        a, b = sd_a[key], sd_b[key]
        if a.shape != b.shape:
            return False
        # Weights round-trip through torch.save/load exactly (no lossy
        # conversion), so require bit-exact equality via allclose with zero
        # tolerance.
        if not torch.allclose(a, b, rtol=0.0, atol=0.0):
            return False
    return True


# --- Strategies --------------------------------------------------------------

# num_classes is 4 on this pipeline, but vary it modestly to exercise the
# config round trip without widening the input space unnecessarily.
_num_classes = st.integers(min_value=2, max_value=5)
_in_features = st.integers(min_value=1, max_value=6)
# BatchNorm1d requires >1 feature; keep hidden >= 2.
_hidden = st.integers(min_value=2, max_value=6)
_epoch = st.integers(min_value=0, max_value=500)
_monitor_metric = st.sampled_from(
    ["val_macro_f1", "val_accuracy", "val_loss", "val_error"]
)
_monitor_value = st.floats(
    min_value=-1e6, max_value=1e6, allow_nan=False, allow_infinity=False
)
_base_model_name = st.sampled_from(
    ["efficientnet_b0", "resnet50", "convnext_tiny", "mobilenetv3_large_100"]
)


def _label_map(num_classes):
    """A label2idx map matching num_classes with Indonesian-ish domain labels."""
    base = ["sehat", "penyakit_kulit", "penyakit_mata", "penyakit_mulut", "lainnya"]
    return {base[i]: i for i in range(num_classes)}


# torch.save/torch.load touch the filesystem, so keep max_examples modest (I/O
# cost per example). 25 examples still exercises a broad spread of
# epoch/metric/config/label-map combinations.
@settings(max_examples=25, deadline=None)
@given(
    in_features=_in_features,
    hidden=_hidden,
    num_classes=_num_classes,
    epoch=_epoch,
    monitor_metric=_monitor_metric,
    monitor_value=_monitor_value,
    base_model_name=_base_model_name,
)
def test_checkpoint_save_load_round_trip(
    tmp_path_factory,
    in_features,
    hidden,
    num_classes,
    epoch,
    monitor_metric,
    monitor_value,
    base_model_name,
):
    label2idx = _label_map(num_classes)

    # A freshly-initialised model whose weights we will checkpoint.
    source_model = _TinyNet(in_features, hidden, num_classes)
    saved_state = {k: v.clone() for k, v in source_model.state_dict().items()}

    ckpt_dir = tmp_path_factory.mktemp("ckpt")
    ckpt_path = os.path.join(str(ckpt_dir), "best_model.pt")

    record = save_best_checkpoint(
        model=source_model,
        ckpt_path=ckpt_path,
        epoch=epoch,
        monitor_metric=monitor_metric,
        monitor_value=monitor_value,
        base_model_name=base_model_name,
        num_classes=num_classes,
        label2idx=label2idx,
    )
    assert os.path.exists(ckpt_path)

    # Fresh target model with the same architecture, then scramble its weights
    # so a correct load must OVERWRITE them with the saved values (Req 6.4:
    # loading restores the Best_Checkpoint weights before evaluation).
    target_model = _TinyNet(in_features, hidden, num_classes)
    _randomize_params(target_model)
    # Precondition: the scrambled target must differ from the saved weights,
    # otherwise the round-trip assertion would be vacuous.
    assert not _state_dicts_equal(target_model.state_dict(), saved_state)

    meta = load_best_checkpoint(target_model, ckpt_path, map_location="cpu")

    # (Req 6.4) Weights are restored exactly: the loaded model's state dict
    # equals the state dict that was saved.
    assert _state_dicts_equal(target_model.state_dict(), saved_state)

    # Metadata round-trips identically through save -> load.
    assert meta["epoch"] == epoch
    assert meta["monitor_metric"] == monitor_metric
    assert meta["monitor_value"] == pytest.approx(monitor_value)
    assert meta["base_model_name"] == base_model_name
    assert meta["num_classes"] == num_classes
    assert meta["label2idx"] == label2idx

    # The record returned by save_best_checkpoint agrees with the loaded
    # metadata (same source of truth written to disk).
    assert record["epoch"] == epoch
    assert record["monitor_metric"] == monitor_metric
    assert record["monitor_value"] == pytest.approx(monitor_value)
    assert record["base_model_name"] == base_model_name
    assert record["num_classes"] == num_classes
    assert record["label2idx"] == label2idx
