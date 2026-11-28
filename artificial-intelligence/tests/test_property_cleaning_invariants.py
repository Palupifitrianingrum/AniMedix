# Feature: ai-model-training-pipeline, Property 5
"""Property-based test for metadata-cleaning invariants.

Property 5: Cleaning removes undersized and corrupt images.
    For any metadata frame, every row surviving ``clean_metadata`` has
    ``min(width, height) >= min_side`` and passed the integrity check
    (no corrupt or undersized image remains).

Validates: Requirements 2.3
Refer to design.md -> "Correctness Properties" -> Property 5.

Design / implementation note
----------------------------
The function under test is the notebook's OWN ``clean_metadata`` (Section 3,
part B of ``training_pipeline.ipynb``, code cell id ``sec3-part-b``). Per the
design it mirrors ``datapreprocess.ipynb`` cleaning and, in order:

  1. drops rows that fail the integrity check (``ok == False``) when an ``ok``
     column is present,
  2. drops whole exact-duplicate groups (same MD5) whose labels conflict,
  3. dedups by MD5 keeping the first row,
  4. drops images whose smallest side ``min(width, height) < min_side``.

``clean_metadata`` is a *pure* function over a DataFrame (it reads no Colab
globals), so we load it by parsing the notebook JSON and exec-ing exactly the
``sec3-part-b`` cell into a dedicated namespace. That cell imports ``numpy`` and
``pandas`` at the top, so those must be importable (they are, in the test
venv). The notebook file itself is NOT modified by this test (other tasks edit
it concurrently).

This test is CPU-only and dependency-light: ``clean_metadata`` needs no torch.
"""

import json
import os

import pandas as pd
from hypothesis import given, settings
from hypothesis import strategies as st

# --- Locate and load the notebook's own clean_metadata -----------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
# Section 3 part-B cell carries this stable id.
_SEC3_PART_B_CELL_ID = "sec3-part-b"


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_code_cell_by_id(cells, cell_id):
    for cell in cells:
        if cell.get("id") == cell_id and cell.get("cell_type") == "code":
            return "".join(cell.get("source", []))
    return None


def _load_cleaning_namespace(notebook_path):
    """Exec the Section 3 part-B cell defining ``clean_metadata``.

    Returns the populated namespace. Fails loudly (AssertionError) if the cell
    cannot be located, so a moved/renamed cell surfaces immediately instead of
    silently testing nothing.
    """
    cells = _load_notebook_cells(notebook_path)

    namespace = {"__name__": "nb_cleaning_invariants"}

    clean_src = _find_code_cell_by_id(cells, _SEC3_PART_B_CELL_ID)
    assert clean_src is not None, (
        f"Could not find code cell id={_SEC3_PART_B_CELL_ID!r} "
        f"(defining clean_metadata) in {notebook_path!r}"
    )
    exec(compile(clean_src, f"<{_SEC3_PART_B_CELL_ID}>", "exec"), namespace)

    assert "clean_metadata" in namespace, (
        "clean_metadata was not defined by sec3-part-b"
    )
    return namespace


_NS = _load_cleaning_namespace(_NOTEBOOK_PATH)
clean_metadata = _NS["clean_metadata"]


# --- Hypothesis strategy for metadata frames ---------------------------------
#
# We generate per-row records with the columns ``clean_metadata`` depends on:
#   - md5    : exact-duplicate key (small alphabet so collisions actually occur)
#   - label  : one of the four classes (so conflicting-label dedup can trigger)
#   - width  : image width  in pixels
#   - height : image height in pixels
#   - ok     : integrity flag (True/False); we always include it so the
#              integrity half of Property 5 is exercised.
#
# Dimensions deliberately straddle the min_side boundary (and include values
# below it) so that the undersized-removal path is hit frequently.

_CLASSES = ["foot_and_mouth", "healthy", "lumpy_skin_disease", "mastitis"]

# min_side the property is checked against. Dimensions range on both sides of it.
_MIN_SIDE = 64

_md5_strategy = st.sampled_from([f"md5_{i:02d}" for i in range(8)])
_label_strategy = st.sampled_from(_CLASSES)
# Span well below and well above _MIN_SIDE so undersized rows are common.
_dim_strategy = st.integers(min_value=1, max_value=256)
_ok_strategy = st.booleans()


@st.composite
def _metadata_rows(draw):
    """Draw a list of metadata row dicts (possibly empty)."""
    n = draw(st.integers(min_value=0, max_value=30))
    rows = []
    for _ in range(n):
        rows.append(
            {
                "md5": draw(_md5_strategy),
                "label": draw(_label_strategy),
                "width": draw(_dim_strategy),
                "height": draw(_dim_strategy),
                "ok": draw(_ok_strategy),
            }
        )
    return rows


def _make_df(rows):
    cols = ["md5", "label", "width", "height", "ok"]
    if not rows:
        return pd.DataFrame({c: [] for c in cols})
    return pd.DataFrame(rows, columns=cols)


@settings(max_examples=100, deadline=None)
@given(rows=_metadata_rows())
def test_surviving_rows_meet_min_side_and_integrity(rows):
    """Property 5: every surviving row has ``min(width, height) >= min_side``
    and ``ok == True`` (no undersized or corrupt image remains)."""
    df = _make_df(rows)

    cleaned = clean_metadata(df, _MIN_SIDE)

    # Nothing survives from an empty frame; vacuously satisfies the invariants.
    for _, row in cleaned.iterrows():
        assert min(row["width"], row["height"]) >= _MIN_SIDE, (
            f"surviving row has smallest side {min(row['width'], row['height'])} "
            f"< min_side {_MIN_SIDE}: {row.to_dict()}"
        )
        assert bool(row["ok"]) is True, (
            f"surviving row failed the integrity check (ok is not True): "
            f"{row.to_dict()}"
        )


@settings(max_examples=100, deadline=None)
@given(rows=_metadata_rows(), min_side=st.integers(min_value=0, max_value=256))
def test_invariants_hold_for_any_min_side(rows, min_side):
    """The min-side invariant holds for an arbitrary ``min_side`` threshold,
    not just the configured default (strengthens the undersized-removal half)."""
    df = _make_df(rows)

    cleaned = clean_metadata(df, min_side)

    for _, row in cleaned.iterrows():
        assert min(row["width"], row["height"]) >= min_side, (
            f"with min_side={min_side}, surviving row has smallest side "
            f"{min(row['width'], row['height'])}: {row.to_dict()}"
        )
        assert bool(row["ok"]) is True, (
            f"surviving corrupt row (ok is not True): {row.to_dict()}"
        )


@settings(max_examples=100, deadline=None)
@given(rows=_metadata_rows())
def test_no_corrupt_row_survives_when_all_ok_false(rows):
    """When every row is marked corrupt (``ok == False``), ``clean_metadata``
    retains nothing -- the integrity filter is honoured even if dimensions and
    MD5s would otherwise pass."""
    df = _make_df(rows)
    if not df.empty:
        df["ok"] = False

    cleaned = clean_metadata(df, _MIN_SIDE)

    assert len(cleaned) == 0, (
        f"expected no survivors when all rows are corrupt, got {len(cleaned)}"
    )


def test_cleaning_keeps_a_valid_row_and_drops_undersized_and_corrupt():
    """Concrete example: a valid, large, intact row survives while an
    undersized row and a corrupt row are both removed (guards against a
    vacuously-passing property where nothing ever survives)."""
    rows = [
        {"md5": "a", "label": "healthy", "width": 128, "height": 128, "ok": True},
        {"md5": "b", "label": "mastitis", "width": 10, "height": 200, "ok": True},
        {"md5": "c", "label": "foot_and_mouth", "width": 200, "height": 200, "ok": False},
    ]
    cleaned = clean_metadata(_make_df(rows), _MIN_SIDE)

    surviving_md5 = set(cleaned["md5"])
    assert surviving_md5 == {"a"}, (
        f"expected only the valid large row to survive, got {surviving_md5}"
    )
    for _, row in cleaned.iterrows():
        assert min(row["width"], row["height"]) >= _MIN_SIDE
        assert bool(row["ok"]) is True
