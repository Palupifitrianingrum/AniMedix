# Feature: ai-model-training-pipeline, Property 11
#
# Property 11: Freeze/unfreeze round trip.
#   For any constructed classifier, after `freeze_backbone` exactly the
#   classifier-head parameters have requires_grad == True (all backbone
#   parameters are frozen), and after a subsequent `unfreeze_all` every
#   parameter has requires_grad == True (full trainability restored).
#
# Validates: Requirements 5.1, 5.2, 5.3
# Refer to design.md Property 11.
#
# The functions under test (`freeze_backbone`, `unfreeze_all`, and the helper
# `_get_head_module`) live in the notebook `training_pipeline.ipynb`, Section 6
# cell with id `sec6-freeze-unfreeze-scheduler`. We load them by parsing the
# notebook JSON and exec-ing exactly that cell into a dedicated namespace so the
# test targets the notebook's own implementation (the notebook file is NOT
# edited by this test).

import json
import os

import pytest

# Skip the whole module gracefully when the heavy deps are not installed
# locally (they are available in the Colab/CI environment the notebook targets).
torch = pytest.importorskip("torch")
timm = pytest.importorskip("timm")

from hypothesis import given, settings
from hypothesis import strategies as st

# --- Resolve paths -----------------------------------------------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_CELL_ID = "sec6-freeze-unfreeze-scheduler"


def _load_cell_namespace(notebook_path, cell_id):
    """Parse the notebook and exec the identified code cell into a namespace.

    Returns the populated namespace dict (containing `freeze_backbone`,
    `unfreeze_all`, `_get_head_module`, etc.). Raises AssertionError if the
    cell cannot be located so a misnamed/moved cell fails loudly.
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

    namespace = {"__name__": "sec6_freeze_unfreeze"}
    exec(compile(source, f"<{cell_id}>", "exec"), namespace)
    return namespace


_NS = _load_cell_namespace(_NOTEBOOK_PATH, _CELL_ID)
freeze_backbone = _NS["freeze_backbone"]
unfreeze_all = _NS["unfreeze_all"]
_get_head_module = _NS["_get_head_module"]

NUM_CLASSES = 4

# A couple of tiny, real timm architectures (built with pretrained=False to stay
# fast and offline). Different head attribute conventions exercise the dynamic
# head resolution (`get_classifier()` / head / fc / classifier).
_TIMM_MODEL_NAMES = ["convnext_atto", "resnet10t"]


class _TinyNet(torch.nn.Module):
    """Minimal nn.Module with a resolvable classifier head via get_classifier().

    Provides a fast, dependency-light fallback case so the property is still
    exercised even for the cheapest possible model.
    """

    def __init__(self, num_classes=NUM_CLASSES):
        super().__init__()
        self.backbone = torch.nn.Sequential(
            torch.nn.Conv2d(3, 4, kernel_size=3, padding=1),
            torch.nn.ReLU(),
            torch.nn.AdaptiveAvgPool2d(1),
            torch.nn.Flatten(),
        )
        self.head = torch.nn.Linear(4, num_classes)

    def get_classifier(self):
        return self.head

    def forward(self, x):
        return self.head(self.backbone(x))


def _build_timm_model(name):
    return timm.create_model(name, pretrained=False, num_classes=NUM_CLASSES)


# Build each model ONCE and reuse it across hypothesis examples. The property
# concerns the requires_grad transition produced by freeze/unfreeze, which is
# re-established from scratch inside freeze_backbone/unfreeze_all on every call,
# so a cached model gives a faithful, fast test. Keys map a sampled label to a
# lazily-constructed, CPU-only model instance.
_MODEL_CACHE = {}


def _get_model(label):
    if label not in _MODEL_CACHE:
        if label == "_tiny":
            model = _TinyNet()
        else:
            model = _build_timm_model(label)
        model.eval()
        for p in model.parameters():
            p.requires_grad = True  # normalize starting state
        _MODEL_CACHE[label] = model
    return _MODEL_CACHE[label]


def _head_param_ids(model):
    head = _get_head_module(model)
    assert head is not None, "head module should be resolvable for test models"
    return {id(p) for p in head.parameters()}


# Prefer the real tiny timm models; always include the minimal fallback net.
_MODEL_LABELS = ["_tiny"] + _TIMM_MODEL_NAMES


@settings(max_examples=100, deadline=None)
@given(label=st.sampled_from(_MODEL_LABELS))
def test_freeze_unfreeze_round_trip(label):
    model = _get_model(label)

    head_ids = _head_param_ids(model)
    all_params = list(model.parameters())
    # Guard: the models we use must actually have both a head and a backbone,
    # otherwise the freeze assertion would be vacuous.
    assert any(id(p) in head_ids for p in all_params)
    assert any(id(p) not in head_ids for p in all_params)

    # --- After freeze_backbone: exactly the head params are trainable --------
    freeze_backbone(model)
    for p in model.parameters():
        if id(p) in head_ids:
            assert p.requires_grad is True, "head params must stay trainable"
        else:
            assert p.requires_grad is False, "backbone params must be frozen"

    # --- After unfreeze_all: every parameter is trainable again --------------
    unfreeze_all(model)
    for p in model.parameters():
        assert p.requires_grad is True, "all params trainable after unfreeze_all"
