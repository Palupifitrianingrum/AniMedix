# Feature: ai-model-training-pipeline, Task 8.4
"""Unit tests for the Model Builder error contracts.

These example-based tests pin the two typed-failure contracts of
``build_model`` (Section 4 of ``training_pipeline.ipynb``):

    * Req 3.5 -- an unrecognized ``timm`` identifier halts construction and
      raises ``ModelConstructionError`` with ``step == "instantiation"`` that
      names the configured ``base_model_name``.
    * Req 3.6 -- a pretrained-weight download/load failure halts construction
      and raises ``ModelConstructionError`` with ``step == "pretrained_weights"``
      that names the configured ``base_model_name``.

Both requirements additionally mandate that *no partially constructed
Classifier is left assigned* on failure. ``build_model`` builds into a local
variable and only ``return``s on full success, so a failing call yields no
model object at all -- it raises instead of returning. These tests assert that
contract by proving the call never produces a return value (the exception
propagates), so nothing partial can be bound by the caller.

Validates: Requirements 3.5, 3.6
Refer to design.md -> Section 4 "Model Builder" and requirements 3.5/3.6.

Loader pattern
--------------
The functions under test live in the notebook. Following the sibling tests
(e.g. ``test_property_base_model_name.py``), we load them by parsing the
notebook JSON and exec-ing exactly the Section 4 code cell into a dedicated
namespace. The notebook file is NOT edited by this test.

Offline / CPU
-------------
The notebook targets Colab, where ``pretrained=True`` would download ImageNet
weights. To stay fully offline and on CPU we monkeypatch ``timm.create_model``
so no network access or weight download ever happens. The Section 4 cell does
``import timm`` and references that same module object, so patching the module
attribute is observed by ``build_model``.
"""

import json
import os

import pytest

# These heavy ML libraries target the Colab runtime and may be absent locally.
# Skip the whole module gracefully (rather than fail) when not installed.
torch = pytest.importorskip("torch")  # noqa: F841  (used via torch.device below)
timm = pytest.importorskip("timm")

# --- Load build_model / ModelConstructionError from the notebook -------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
# Section 4 "Model Builder" code cell. The notebook assigns opaque ids; this is
# the cell that defines ModelConstructionError + build_model.
_CELL_ID = "653daac0"


def _load_cell_namespace(notebook_path, cell_id):
    """Parse the notebook and exec the identified code cell into a namespace.

    Returns the populated namespace dict (containing ``build_model`` and
    ``ModelConstructionError``). Raises AssertionError if the cell cannot be
    located so a moved/renamed cell fails loudly instead of silently.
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

    namespace = {"__name__": "sec4_model_builder"}
    exec(compile(source, f"<{cell_id}>", "exec"), namespace)
    return namespace


_NS = _load_cell_namespace(_NOTEBOOK_PATH, _CELL_ID)
build_model = _NS["build_model"]
ModelConstructionError = _NS["ModelConstructionError"]

NUM_CLASSES = 4
_DEVICE = torch.device("cpu")  # CPU-only; the model is never actually built

# A base_model_name that is NOT a recognized timm identifier. ``build_model``
# classifies this via ``_is_unknown_model_error`` -> step="instantiation",
# regardless of what the (patched) create_model does.
_UNKNOWN_NAME = "definitely_not_a_real_timm_model_xyz_123"

# A base_model_name that IS a recognized timm identifier. We rely on it being
# present in ``timm.list_models()`` so that a create_model failure is NOT
# misclassified as "unknown model" -- it must be routed to the weight-loading
# step instead. ConvNeXt-Tiny is the design's default Base_Model_Name.
_KNOWN_NAME = "convnext_tiny"


def _install_create_model_raising(monkeypatch, exc):
    """Patch ``timm.create_model`` to record calls and raise ``exc``.

    Returns a list recording the names create_model was called with, so a test
    can assert whether (and with what) instantiation was attempted. No network
    or weight download occurs because the real create_model is never run.
    """
    calls = []

    def _fake_create_model(name, *args, **kwargs):
        calls.append(name)
        raise exc

    monkeypatch.setattr(timm, "create_model", _fake_create_model)
    return calls


# --- Req 3.5: unrecognized identifier -> step="instantiation" ----------------


def test_invalid_identifier_raises_instantiation_step_naming_model(monkeypatch):
    """Unknown base_model_name -> ModelConstructionError(step='instantiation').

    The error must name the configured base_model_name, and the call must raise
    rather than return (no partial Classifier bound). Validates Req 3.5.
    """
    # Even if create_model is somehow reached, make it fail; but for an unknown
    # name ``_is_unknown_model_error`` short-circuits on timm.list_models().
    calls = _install_create_model_raising(
        monkeypatch, RuntimeError(f"Unknown model ({_UNKNOWN_NAME!r})")
    )

    sentinel = object()
    result = sentinel
    with pytest.raises(ModelConstructionError) as excinfo:
        result = build_model(_UNKNOWN_NAME, NUM_CLASSES, _DEVICE)

    err = excinfo.value
    assert err.step == "instantiation", (
        f"unknown identifier must be step='instantiation', got {err.step!r}"
    )
    # The error names the configured Base_Model_Name (Req 3.5).
    assert err.base_model_name == _UNKNOWN_NAME
    # The failed step is named in the human-readable message too.
    assert "instantiation" in str(err)
    assert _UNKNOWN_NAME in str(err)
    # No partial Classifier assigned: build_model raised, so nothing was bound.
    assert result is sentinel, (
        "build_model must raise (not return) on failure so no partial "
        "Classifier is assigned to the caller"
    )
    assert not isinstance(result, torch.nn.Module)


# --- Req 3.6: pretrained-weight download/load failure ------------------------


@pytest.mark.parametrize(
    "message",
    [
        "Failed to download pretrained weights from url",
        "HTTPError: could not download checkpoint",
        "unable to load pretrained state_dict",
    ],
)
def test_weight_load_failure_raises_pretrained_weights_step(monkeypatch, message):
    """Weight download/load failure -> step='pretrained_weights' naming model.

    The identifier IS a recognized timm name, so a create_model failure whose
    message looks like a weight/download problem must be classified as the
    pretrained-weight-loading step -- not instantiation. Validates Req 3.6.
    """
    # Guard: the known name really is recognized, otherwise build_model would
    # (correctly) classify any failure as 'instantiation'.
    assert _KNOWN_NAME.lower() in {m.lower() for m in timm.list_models()}, (
        f"{_KNOWN_NAME!r} must be a recognized timm identifier for this test"
    )

    calls = _install_create_model_raising(monkeypatch, RuntimeError(message))

    sentinel = object()
    result = sentinel
    with pytest.raises(ModelConstructionError) as excinfo:
        result = build_model(_KNOWN_NAME, NUM_CLASSES, _DEVICE)

    err = excinfo.value
    assert err.step == "pretrained_weights", (
        f"weight-load failure must be step='pretrained_weights', got {err.step!r}"
    )
    # The error names the configured Base_Model_Name (Req 3.6).
    assert err.base_model_name == _KNOWN_NAME
    assert "pretrained_weights" in str(err)
    assert _KNOWN_NAME in str(err)
    # Validation passed for a valid-length known name, so create_model WAS
    # reached (and failed there) -- confirming the failure is a weight-step one.
    assert calls == [_KNOWN_NAME]
    # No partial Classifier assigned: build_model raised, so nothing was bound.
    assert result is sentinel, (
        "build_model must raise (not return) on weight failure so no partial "
        "Classifier is assigned to the caller"
    )
    assert not isinstance(result, torch.nn.Module)
