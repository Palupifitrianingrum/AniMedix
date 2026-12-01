# Feature: ai-model-training-pipeline, Property 10
"""Property-based test for Base_Model_Name validation.

Property 10: Base-model-name validation.
    For any string, ``build_model`` accepts the configured Base_Model_Name as
    valid input only if it is non-empty and at most 128 characters, and rejects
    empty or over-length names *before* instantiation -- raising
    ``ModelConstructionError`` with ``step == "instantiation"``.

Validates: Requirements 3.1
Refer to design.md -> "Correctness Properties" -> Property 10.

Design note
-----------
``build_model`` (Section 4 of ``training_pipeline.ipynb``) validates the name
BEFORE it ever calls ``timm.create_model``:

    * not a ``str``                       -> ModelConstructionError(step="instantiation")
    * ``len == 0`` or ``len > 128``       -> ModelConstructionError(step="instantiation")
    * valid length but unknown identifier -> ModelConstructionError(step="instantiation")

This test targets that validation boundary. The functions under test live in
the notebook; we load them by parsing the notebook JSON and exec-ing exactly
the Section 4 code cell into a dedicated namespace (the loader pattern used by
the sibling property tests). The notebook file is NOT edited by this test.

To stay fast and fully offline (the notebook targets Colab where
``pretrained=True`` would download ImageNet weights), we monkeypatch
``timm.create_model`` to raise an "Unknown model" error. The empty/over-length
cases must raise *before* that patched function is ever reached, so a tripwire
records whether ``create_model`` was called -- proving the length/emptiness
validation happens ahead of any timm instantiation.
"""

import json
import os

import pytest

# These heavy ML libraries target the Colab runtime and may be absent locally.
# Skip the whole module gracefully (rather than fail) when not installed.
torch = pytest.importorskip("torch")  # noqa: F841  (imported by the exec'd cell)
timm = pytest.importorskip("timm")

from hypothesis import given, settings  # noqa: E402
from hypothesis import strategies as st  # noqa: E402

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


def _install_create_model_tripwire(monkeypatch):
    """Replace ``timm.create_model`` with a stub that records calls and raises.

    The stub mimics timm's behaviour for an unrecognised identifier
    (``RuntimeError('Unknown model ...')``) so no network/weights are needed.
    Returns a one-element list ``calls`` recording the names passed to it, so
    tests can assert whether instantiation was reached.

    The Section 4 cell does ``import timm`` and references that same module
    object from its namespace, so patching the module attribute here is seen by
    ``build_model``.
    """
    calls = []

    def _fake_create_model(name, *args, **kwargs):
        calls.append(name)
        raise RuntimeError(f"Unknown model ({name!r})")

    monkeypatch.setattr(timm, "create_model", _fake_create_model)
    return calls


# --- Strategies for the three length regimes ---------------------------------

# Empty string: the lower rejected boundary.
_empty = st.just("")

# Valid length: 1..128 characters (inclusive) -> accepted by the validator.
_valid_len = st.text(min_size=1, max_size=128)

# Over-length: strictly greater than 128 characters -> rejected.
_over_len = st.text(min_size=129, max_size=400)


@settings(max_examples=100, deadline=None)
@given(name=_empty | _over_len)
def test_empty_or_overlength_rejected_before_instantiation(name, monkeypatch):
    """Empty or >128-char names raise step='instantiation' BEFORE create_model.

    Validates: Requirements 3.1 (Property 10 rejection half).
    """
    # Guard: we are only feeding the rejected regime here.
    assert len(name) == 0 or len(name) > 128

    calls = _install_create_model_tripwire(monkeypatch)

    with pytest.raises(ModelConstructionError) as excinfo:
        build_model(name, NUM_CLASSES, _DEVICE)

    err = excinfo.value
    # Rejected at the validation step, not the weight-loading step.
    assert err.step == "instantiation", (
        f"expected step='instantiation' for name of len {len(name)}, got {err.step!r}"
    )
    # The error must name the offending Base_Model_Name (Req 3.5/3.6 contract).
    assert err.base_model_name == name
    # Crucially: validation happened BEFORE any timm instantiation.
    assert calls == [], (
        "create_model must NOT be called for an empty/over-length name; "
        f"it was called with {calls!r}"
    )


@settings(max_examples=100, deadline=None)
@given(name=_valid_len)
def test_valid_length_passes_validation_and_reaches_instantiation(name, monkeypatch):
    """Non-empty, <=128-char names pass validation and DO reach create_model.

    This is the acceptance half of Property 10: a valid-length name is accepted
    by the validator, so control flow proceeds to instantiation. We force that
    instantiation to fail (patched 'Unknown model' error) to stay offline; the
    resulting error is still step='instantiation' (unknown identifier), which
    confirms the name was NOT rejected by the length/emptiness guard.

    Validates: Requirements 3.1 (Property 10 acceptance half).
    """
    assert 1 <= len(name) <= 128

    calls = _install_create_model_tripwire(monkeypatch)

    with pytest.raises(ModelConstructionError) as excinfo:
        build_model(name, NUM_CLASSES, _DEVICE)

    err = excinfo.value
    # The valid-length name passed validation -> create_model was reached.
    assert calls == [name], (
        f"a valid-length name should reach create_model exactly once; calls={calls!r}"
    )
    # Our stub raises an 'Unknown model' error, so the classified step is
    # 'instantiation' (unrecognised identifier) -- never 'pretrained_weights'.
    assert err.step == "instantiation", (
        f"unknown-identifier failure should be step='instantiation', got {err.step!r}"
    )
    assert err.base_model_name == name
