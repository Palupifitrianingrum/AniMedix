# Feature: ai-model-training-pipeline, Property 17
"""Property-based test for TTA mean-aggregation of softmax probabilities.

Property 17: TTA aggregation yields valid probability distributions.
    For any stack of per-variant class-probability distributions for a set of
    images, ``aggregate_tta`` returns exactly one distribution per image, and
    each aggregated row is a valid probability distribution (all entries
    non-negative and summing to 1 within floating-point tolerance).

Validates: Requirements 8.2
Refer to design.md -> "Correctness Properties" -> Property 17.

Design / implementation note
----------------------------
The function under test is the notebook's OWN ``aggregate_tta`` (Section 7 of
``training_pipeline.ipynb``). It implements ``tta_aggregation="mean"``: the
mean of the per-variant softmax vectors, re-normalized defensively so each row
sums to 1. It is *pure numpy* and accepts numpy arrays directly -- no tensors
required.

The Section 7 cell has no notebook ``id``, so we locate it by scanning for the
code cell whose source defines ``aggregate_tta`` (the orchestrator's suggested
locator), mirroring the exec-the-cell loader pattern used by the other
property tests. The notebook file itself is NOT modified by this test.

That cell imports ``torch`` / ``torch.nn.functional`` at the top and uses
``@torch.no_grad()`` decorators, so exec-ing it needs ``torch`` importable.
``aggregate_tta`` itself has no torch dependency, so when real torch is absent
(as on the dedicated ``artificial-intelligence/.venv``) we exec the cell with a
minimal ``torch`` stub that only provides what the cell references at import
time. This lets the pure-numpy property actually run instead of skipping.
"""

import json
import os
import sys
import types

import numpy as np
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

# numpy is a hard dependency of both the test and aggregate_tta.
pytest.importorskip("numpy")

NUM_CLASSES = 4

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_section7_source(cells):
    """Return the source of the Section 7 code cell (the one defining
    ``aggregate_tta``). Returns ``None`` if not found."""
    for cell in cells:
        if cell.get("cell_type") != "code":
            continue
        src = "".join(cell.get("source", []))
        if "def aggregate_tta" in src:
            return src
    return None


def _make_torch_stub():
    """Minimal ``torch`` stub providing only what the Section 7 cell needs at
    import time: ``torch.no_grad`` (used as a decorator) and
    ``torch.nn.functional`` (imported as ``F``). ``aggregate_tta`` uses none of
    these, so function bodies never run against the stub."""

    def no_grad(*_args, **_kwargs):
        # Used as ``@torch.no_grad()`` -> must return a passthrough decorator.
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


def _load_aggregate_tta(notebook_path):
    cells = _load_notebook_cells(notebook_path)
    src = _find_section7_source(cells)
    assert src is not None, (
        "Could not find the Section 7 code cell defining aggregate_tta in "
        f"{notebook_path!r}"
    )

    injected = []
    if "torch" not in sys.modules:
        # Exec the cell against a minimal torch stub so the pure-numpy
        # aggregate_tta can be defined without a real torch install.
        torch_stub, nn_mod, functional_mod = _make_torch_stub()
        sys.modules["torch"] = torch_stub
        sys.modules["torch.nn"] = nn_mod
        sys.modules["torch.nn.functional"] = functional_mod
        injected = ["torch", "torch.nn", "torch.nn.functional"]

    try:
        namespace = {"__name__": "nb_section7_tta"}
        exec(compile(src, "<section7-evaluator>", "exec"), namespace)
    finally:
        for name in injected:
            sys.modules.pop(name, None)

    assert "aggregate_tta" in namespace, (
        "aggregate_tta was not defined by the Section 7 cell"
    )
    return namespace["aggregate_tta"]


aggregate_tta = _load_aggregate_tta(_NOTEBOOK_PATH)


@st.composite
def _variant_prob_stack(draw):
    """Draw a stack of per-variant probability vectors.

    Shape (num_variants, N, num_classes); every row across every variant is a
    valid softmax distribution over the four classes -- exactly what per-image
    TTA variants produce before aggregation.
    """
    num_variants = draw(st.integers(min_value=1, max_value=6))
    n = draw(st.integers(min_value=1, max_value=20))
    raw = draw(
        st.lists(
            st.lists(
                st.lists(
                    st.floats(min_value=0.0, max_value=1.0, allow_nan=False,
                              allow_infinity=False),
                    min_size=NUM_CLASSES,
                    max_size=NUM_CLASSES,
                ),
                min_size=n,
                max_size=n,
            ),
            min_size=num_variants,
            max_size=num_variants,
        )
    )
    arr = np.asarray(raw, dtype=np.float64) + 1e-9  # avoid all-zero rows
    arr = arr / arr.sum(axis=2, keepdims=True)  # normalize each variant's rows
    return arr


@settings(max_examples=100, deadline=None)
@given(prob_stack=_variant_prob_stack())
def test_tta_aggregation_yields_valid_distributions(prob_stack):
    """Mean-aggregated TTA rows are valid probability distributions (Property 17)."""
    num_variants, n, num_classes = prob_stack.shape

    agg = aggregate_tta(prob_stack)

    # (a) Exactly one distribution per image.
    assert agg.shape == (n, num_classes)

    # (b) Non-negative entries.
    assert np.all(agg >= 0.0), f"aggregated probs have negatives: {agg}"

    # (c) Each row sums to 1 within floating-point tolerance.
    row_sums = agg.sum(axis=1)
    assert np.allclose(row_sums, 1.0, atol=1e-9), (
        f"aggregated rows do not sum to 1: {row_sums}"
    )


def test_tta_aggregation_single_image_2d_input():
    """2D input (num_variants, num_classes) -> one valid distribution (Property 17)."""
    # Two variants for a single image; each already a valid distribution.
    stack = np.array([[0.1, 0.2, 0.3, 0.4], [0.4, 0.3, 0.2, 0.1]])
    agg = aggregate_tta(stack)
    assert agg.shape == (NUM_CLASSES,)
    assert np.all(agg >= 0.0)
    assert np.isclose(agg.sum(), 1.0, atol=1e-9)
