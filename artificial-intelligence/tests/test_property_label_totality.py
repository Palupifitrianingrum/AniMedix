# Feature: ai-model-training-pipeline, Property 4
"""Property-based test for label-assignment totality.

Property 4: Label assignment is total over the four classes.
    For any image whose folder/subpath is drawn from the dataset's known
    vocabulary, ``infer_label`` returns exactly one of
    ``{healthy, lumpy_skin_disease, foot_and_mouth, mastitis}``, and every
    retained image gets exactly one of the four labels.

Validates: Requirements 2.2
Refer to design.md -> "Correctness Properties" -> Property 4.

Design / implementation note
----------------------------
The function under test is the notebook's OWN ``infer_label`` (Section 3,
part A of ``training_pipeline.ipynb``, code cell id ``sec3-part-a``). Per the
design it maps a ``(source_folder, sub_path)`` pair to exactly one of the four
cattle disease classes:

  - folder contains ``healthy``  -> ``healthy``
  - folder contains ``lumpy``    -> ``lumpy_skin_disease``
  - folder contains ``foot``     -> ``foot_and_mouth``
  - folder contains ``mastitis``:
      * sub_path contains ``normal`` / ``healthy`` / ``negative`` -> ``healthy``
      * otherwise                                                 -> ``mastitis``

``infer_label`` is a *pure* function (it reads no Colab globals), so we load it
by parsing the notebook JSON and exec-ing exactly the ``sec3-part-a`` cell into
a dedicated namespace. The canonical class order (``CLASSES`` / ``label2idx``)
lives in the Section 0 cell; we exec that cell too, seeding a minimal
``CONFIG`` so its ``num_classes`` assertion passes. The notebook file itself is
NOT modified by this test (other tasks edit it concurrently).

This test is CPU-only and dependency-light: ``infer_label`` needs no torch.
"""

import json
import os

from hypothesis import given, settings
from hypothesis import strategies as st

# --- Locate and load the notebook's own infer_label + CLASSES ----------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
# Section 3 part-A cell carries this stable id; the Section 0 CLASSES cell is
# located by content (it has no id) because it is the single source defining
# the fixed class order.
_SEC3_PART_A_CELL_ID = "sec3-part-a"
_CLASSES_MARKER = "CLASSES = ["


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_code_cell_by_id(cells, cell_id):
    for cell in cells:
        if cell.get("id") == cell_id and cell.get("cell_type") == "code":
            return "".join(cell.get("source", []))
    return None


def _find_code_cell_by_marker(cells, marker):
    for cell in cells:
        if cell.get("cell_type") != "code":
            continue
        source = "".join(cell.get("source", []))
        if marker in source:
            return source
    return None


def _load_label_namespace(notebook_path):
    """Exec the Section 0 (CLASSES) + Section 3 part-A (infer_label) cells.

    Returns the populated namespace. Fails loudly (AssertionError) if either
    cell cannot be located, so a moved/renamed cell surfaces immediately
    instead of silently testing nothing.
    """
    cells = _load_notebook_cells(notebook_path)

    # Minimal CONFIG so the Section 0 cell's `num_classes` assertion passes
    # without pulling in the real (Colab-only) Config Block.
    namespace = {"__name__": "nb_label_totality", "CONFIG": {"num_classes": 4}}

    classes_src = _find_code_cell_by_marker(cells, _CLASSES_MARKER)
    assert classes_src is not None, (
        f"Could not find the CLASSES/label2idx cell (marker {_CLASSES_MARKER!r}) "
        f"in {notebook_path!r}"
    )
    exec(compile(classes_src, "<section0-classes>", "exec"), namespace)

    infer_src = _find_code_cell_by_id(cells, _SEC3_PART_A_CELL_ID)
    assert infer_src is not None, (
        f"Could not find code cell id={_SEC3_PART_A_CELL_ID!r} "
        f"(defining infer_label) in {notebook_path!r}"
    )
    exec(compile(infer_src, f"<{_SEC3_PART_A_CELL_ID}>", "exec"), namespace)

    assert "infer_label" in namespace, "infer_label was not defined by sec3-part-a"
    assert "CLASSES" in namespace, "CLASSES was not defined by the Section 0 cell"
    return namespace


_NS = _load_label_namespace(_NOTEBOOK_PATH)
infer_label = _NS["infer_label"]
CLASSES = _NS["CLASSES"]

# The four target classes, as a set for fast membership checks.
_EXPECTED_CLASSES = {"foot_and_mouth", "healthy", "lumpy_skin_disease", "mastitis"}

# Guard: the notebook's canonical class order must be exactly the four classes
# this property is defined over. If this ever drifts, the property's premise is
# invalid and we want to know.
assert set(CLASSES) == _EXPECTED_CLASSES, (
    f"Notebook CLASSES {CLASSES!r} do not match the four expected classes"
)


# --- Known folder / subpath vocabulary ---------------------------------------
#
# These mirror the dataset folder names the preprocessing notebook maps with
# `infer_label`: top-level class folders whose names contain the discriminating
# token (`healthy`, `lumpy`, `foot`, `mastitis`), plus the mastitis dataset's
# nested subfolders. The strategy draws folder/subpath pairs from THIS
# vocabulary only -- the "known vocabulary" the property is scoped to.

# Representative source-folder names actually seen for each class, including the
# naming variations the substring rules are designed to absorb.
_SOURCE_FOLDERS = {
    "healthy": [
        "healthy",
        "Healthy",
        "healthy cows",
        "Healthy_Cattle",
        "healthy-cow",
    ],
    "lumpy_skin_disease": [
        "lumpy",
        "Lumpy",
        "lumpy skin disease",
        "Lumpy_Skin_Disease",
        "LumpySkin",
    ],
    "foot_and_mouth": [
        "foot",
        "Foot",
        "foot and mouth",
        "Foot_and_Mouth_Disease",
        "FMD foot",
    ],
    "mastitis": [
        "mastitis",
        "Mastitis",
        "Mastitis_Dataset",
        "cow mastitis",
    ],
}

# Subfolders that appear UNDER a mastitis folder. The three "benign" tokens must
# re-route to `healthy`; any other subfolder (incl. empty) stays `mastitis`.
_MASTITIS_HEALTHY_SUBFOLDERS = ["normal", "Normal", "healthy", "Healthy", "negative", "NEGATIVE"]
_MASTITIS_DISEASE_SUBFOLDERS = ["", "positive", "Positive", "affected", "sick", "mastitis"]


def _folder_strategy_for(expected_class):
    """A strategy drawing source-folder names known to map to `expected_class`."""
    return st.sampled_from(_SOURCE_FOLDERS[expected_class])


# Arbitrary nested subpath for the non-mastitis classes: for those, the subpath
# is irrelevant to the mapping, so we let it range over plausible nested dirs
# (and the empty string) to prove it does not perturb the result.
_GENERIC_SUBPATHS = st.sampled_from(
    ["", "train", "test/images", "set1", "a/b/c", "images"]
)


@st.composite
def _known_vocabulary_case(draw):
    """Draw a (source_folder, sub_path, expected_label) triple from the known
    dataset vocabulary, with the expected label computed from the design's
    mapping rules (independently of ``infer_label``)."""
    cls = draw(st.sampled_from(sorted(_SOURCE_FOLDERS)))

    if cls == "mastitis":
        # Mastitis folders split on the subpath token.
        benign = draw(st.booleans())
        if benign:
            sub_path = draw(st.sampled_from(_MASTITIS_HEALTHY_SUBFOLDERS))
            expected = "healthy"
        else:
            sub_path = draw(st.sampled_from(_MASTITIS_DISEASE_SUBFOLDERS))
            expected = "mastitis"
        source_folder = draw(_folder_strategy_for("mastitis"))
    else:
        source_folder = draw(_folder_strategy_for(cls))
        sub_path = draw(_GENERIC_SUBPATHS)
        expected = cls

    return source_folder, sub_path, expected


@settings(max_examples=200, deadline=None)
@given(case=_known_vocabulary_case())
def test_infer_label_is_total_over_known_vocabulary(case):
    """For any folder/subpath from the known vocabulary, ``infer_label`` returns
    exactly one of the four classes (Property 4, totality half)."""
    source_folder, sub_path, expected = case

    label = infer_label(source_folder, sub_path)

    # Totality: the result is always exactly one of the four classes -- never
    # None, never an unexpected string, never an exception for known inputs.
    assert label in _EXPECTED_CLASSES, (
        f"infer_label({source_folder!r}, {sub_path!r}) returned {label!r}, "
        f"which is not one of the four classes {_EXPECTED_CLASSES}"
    )
    # And it matches the independently-derived expected label, so "exactly one"
    # really is the *right* one, not just any member of the set.
    assert label == expected, (
        f"infer_label({source_folder!r}, {sub_path!r}) returned {label!r}, "
        f"expected {expected!r}"
    )


@settings(max_examples=200, deadline=None)
@given(case=_known_vocabulary_case())
def test_infer_label_result_is_deterministic(case):
    """``infer_label`` is a pure function: the same known input yields the same
    single class on repeated calls (supports the 'exactly one' guarantee)."""
    source_folder, sub_path, _ = case
    first = infer_label(source_folder, sub_path)
    second = infer_label(source_folder, sub_path)
    assert first == second


def test_every_class_is_reachable_from_the_vocabulary():
    """Sanity guard: the known vocabulary actually exercises all four classes,
    so the totality property above is not vacuously true for any class."""
    produced = set()
    for cls, folders in _SOURCE_FOLDERS.items():
        for folder in folders:
            if cls == "mastitis":
                produced.add(infer_label(folder, "positive"))
                produced.add(infer_label(folder, "normal"))
            else:
                produced.add(infer_label(folder, ""))
    assert produced == _EXPECTED_CLASSES, (
        f"known vocabulary only reached {produced}, expected all of "
        f"{_EXPECTED_CLASSES}"
    )
