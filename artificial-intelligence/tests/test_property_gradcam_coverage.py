# Feature: ai-model-training-pipeline, Property 18
"""Property-based test for Grad-CAM selection class coverage.

Property 18: Grad-CAM selection covers every present class.
    For any test-split metadata frame, the set of classes for which a Grad-CAM
    sample is selected is exactly the set of classes PRESENT in the test split:
    every present class gets at least one selected image, and no absent class
    is ever selected.

Validates: Requirements 9.4
Refer to design.md -> "Correctness Properties" -> Property 18.

Design / implementation note
----------------------------
The function under test is the notebook's OWN ``_select_gradcam_samples``
(Section 8 of ``training_pipeline.ipynb``), the pure selection logic that drives
``gradcam_overlays``. It takes a test-split DataFrame (needs only ``label`` and
``path`` columns) plus the label map, iterates the four classes, and selects the
first row of every class that has >=1 test row -- skipping absent classes
(Req 9.4). It reads no Colab globals and needs NO torch.

The Section 8 cell top-level does ``import torch`` (needed by the overlay
functions), so exec-ing the whole cell would require torch. We instead parse the
cell with ``ast`` and exec ONLY the ``_select_gradcam_samples`` function
definition, keeping this test torch-free and dependency-light (pandas only). The
notebook file itself is NOT modified by this test (other tasks edit it
concurrently).
"""

import ast
import json
import os

import pytest

# _select_gradcam_samples operates on a pandas DataFrame; skip gracefully if
# pandas is unavailable in this environment.
pd = pytest.importorskip("pandas")

from hypothesis import given, settings  # noqa: E402
from hypothesis import strategies as st  # noqa: E402

# --- Locate and load the notebook's own _select_gradcam_samples --------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
# The Section 8 code cell carries no stable id; it is located by content -- it
# is the single cell defining both the selection logic and the overlay driver.
_SEC8_MARKERS = ("def gradcam_overlays", "def _select_gradcam_samples")
_SELECT_FN = "_select_gradcam_samples"

# Canonical fixed class order (Section 0). The property is scoped to these four.
_CLASSES = ("foot_and_mouth", "healthy", "lumpy_skin_disease", "mastitis")
_LABEL_MAP = {
    "label2idx": {label: idx for idx, label in enumerate(_CLASSES)},
    "idx2label": {idx: label for idx, label in enumerate(_CLASSES)},
}


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_code_cell_by_markers(cells, markers):
    for cell in cells:
        if cell.get("cell_type") != "code":
            continue
        source = "".join(cell.get("source", []))
        if all(marker in source for marker in markers):
            return source
    return None


def _load_select_fn(notebook_path):
    """AST-extract and exec ONLY ``_select_gradcam_samples`` (torch-free).

    Fails loudly (AssertionError) if the Section 8 cell or the function cannot
    be located, so a moved/renamed cell surfaces immediately instead of
    silently testing nothing.
    """
    cells = _load_notebook_cells(notebook_path)
    src = _find_code_cell_by_markers(cells, _SEC8_MARKERS)
    assert src is not None, (
        f"Could not find the Section 8 Grad-CAM cell (markers {_SEC8_MARKERS!r}) "
        f"in {notebook_path!r}"
    )

    tree = ast.parse(src)
    fn_nodes = [
        node
        for node in tree.body
        if isinstance(node, ast.FunctionDef) and node.name == _SELECT_FN
    ]
    assert fn_nodes, (
        f"{_SELECT_FN!r} was not defined by the Section 8 cell in {notebook_path!r}"
    )

    namespace = {"__name__": "nb_gradcam_coverage"}
    module = ast.Module(body=fn_nodes, type_ignores=[])
    exec(compile(module, "<section8-select>", "exec"), namespace)
    assert _SELECT_FN in namespace, f"{_SELECT_FN!r} was not exec'd"
    return namespace[_SELECT_FN]


_select_gradcam_samples = _load_select_fn(_NOTEBOOK_PATH)


# --- Strategy: test-split frames over arbitrary subsets of the four classes --


@st.composite
def _test_split_frame(draw):
    """Draw a (DataFrame, present_classes) pair.

    ``present_classes`` is an arbitrary subset of the four classes; the frame
    has one or more rows per present class (and none for absent classes), in
    shuffled order so selection does not accidentally depend on class grouping.
    """
    present = draw(
        st.lists(st.sampled_from(_CLASSES), min_size=0, max_size=4, unique=True)
    )
    rows = []
    for label in present:
        count = draw(st.integers(min_value=1, max_value=3))
        for _ in range(count):
            idx = len(rows)
            rows.append({"label": label, "path": f"/tmp/{label}_{idx}.jpg"})
    rows = draw(st.permutations(rows))
    return pd.DataFrame(rows, columns=["label", "path"]), set(present)


@settings(max_examples=150, deadline=None)
@given(case=_test_split_frame())
def test_selected_classes_equal_present_classes(case):
    """Selected sample classes == classes present in the test split (Property 18)."""
    test_df, present = case

    samples = _select_gradcam_samples(test_df, _LABEL_MAP)
    selected_classes = {s["true_label"] for s in samples}

    # Exact-coverage: present classes each selected, absent classes never.
    assert selected_classes == present, (
        f"selected classes {selected_classes} != present classes {present}"
    )


@settings(max_examples=150, deadline=None)
@given(case=_test_split_frame())
def test_at_most_one_sample_per_present_class(case):
    """Each present class contributes exactly one selected sample (>=1 per class,
    no duplicates), and every sample carries the correct label index + a path
    drawn from that class's rows."""
    test_df, present = case

    samples = _select_gradcam_samples(test_df, _LABEL_MAP)

    labels = [s["true_label"] for s in samples]
    # No class selected twice.
    assert len(labels) == len(set(labels)), f"duplicate class selected: {labels}"
    # One sample per present class.
    assert len(samples) == len(present)

    for sample in samples:
        label = sample["true_label"]
        assert sample["true_idx"] == _LABEL_MAP["label2idx"][label]
        # The chosen path belongs to a row of that class.
        class_paths = set(test_df[test_df["label"] == label]["path"])
        assert sample["path"] in class_paths


def test_empty_test_split_selects_nothing():
    """A test split with no rows selects no samples (no present class)."""
    empty = pd.DataFrame({"label": [], "path": []})
    assert _select_gradcam_samples(empty, _LABEL_MAP) == []
