# Feature: ai-model-training-pipeline, Property 2
"""Property-based test for deterministic split membership.

Property 2: Deterministic split membership.
    For any dataset, running ``make_splits`` twice with the same seed on the
    same data produces identical ``train``/``val``/``test`` membership (the
    split is a deterministic function of the data and seed).

Validates: Requirements 11.1
Refer to design.md -> "Correctness Properties" -> Property 2.

Design / implementation note
----------------------------
The function under test is the notebook's OWN ``make_splits`` (Section 3,
part B2 of ``training_pipeline.ipynb``, code cell id
``sec3-part-b2-make-splits``). It assigns a ``split`` column
(``train``/``val``/``test``) group-aware (keyed on ``group_id``) and stratified
(on ``label_idx`` if present, else encoded from ``label``) via a two-stage
``StratifiedGroupKFold`` whose randomness flows entirely through ``seed``
(``shuffle=True, random_state=seed``). Membership is therefore a deterministic
function of the data and the seed.

``make_splits`` is a *pure* function (it reads no Colab globals and does not
mutate its input), so we load it by parsing the notebook JSON and exec-ing
exactly the ``sec3-part-b2-make-splits`` cell into a dedicated namespace. This
mirrors the loader pattern in ``test_property_label_totality.py``. The notebook
file itself is NOT modified by this test (other tasks edit it concurrently).

The cell imports ``numpy``, ``pandas`` and ``sklearn.model_selection``; those
are provided by the dedicated ``artificial-intelligence/.venv``.
"""

import json
import os

import pytest

# make_splits needs these at import/exec time; skip gracefully if absent.
np = pytest.importorskip("numpy")
pd = pytest.importorskip("pandas")
pytest.importorskip("sklearn")

from hypothesis import given, settings  # noqa: E402
from hypothesis import strategies as st  # noqa: E402

# --- Locate and load the notebook's own make_splits --------------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_MAKE_SPLITS_CELL_ID = "sec3-part-b2-make-splits"


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_code_cell_by_id(cells, cell_id):
    for cell in cells:
        if cell.get("id") == cell_id and cell.get("cell_type") == "code":
            return "".join(cell.get("source", []))
    return None


def _load_make_splits(notebook_path):
    """Exec the Section 3 part-B2 cell and return its ``make_splits``.

    Fails loudly (AssertionError) if the cell cannot be located, so a
    moved/renamed cell surfaces immediately instead of silently testing
    nothing.
    """
    cells = _load_notebook_cells(notebook_path)
    namespace = {"__name__": "nb_split_deterministic"}

    src = _find_code_cell_by_id(cells, _MAKE_SPLITS_CELL_ID)
    assert src is not None, (
        f"Could not find code cell id={_MAKE_SPLITS_CELL_ID!r} "
        f"(defining make_splits) in {notebook_path!r}"
    )
    exec(compile(src, f"<{_MAKE_SPLITS_CELL_ID}>", "exec"), namespace)

    assert "make_splits" in namespace, (
        "make_splits was not defined by the sec3-part-b2-make-splits cell"
    )
    return namespace["make_splits"]


make_splits = _load_make_splits(_NOTEBOOK_PATH)

# The four cattle disease classes used throughout the pipeline.
_CLASSES = ["foot_and_mouth", "healthy", "lumpy_skin_disease", "mastitis"]


# --- Synthetic grouped/labeled DataFrame generation --------------------------
#
# make_splits runs a two-stage StratifiedGroupKFold: stage 1 uses n_splits=7,
# stage 2 uses n_splits=6 on the remaining train+val. StratifiedGroupKFold
# imposes two input requirements we must respect to stay inside make_splits'
# valid domain:
#   1. Each class must have at least `n_splits` *rows* (it checks the per-row
#      target `y`, raising ValueError if any class has fewer members than
#      n_splits). So stage 1 needs >= 7 rows/class and stage 2 needs >= 6
#      rows/class among the train+val remainder.
#   2. For a clean group-aware split, every group should be class-pure (a group
#      maps to exactly one class), so a whole group lands in a single split.
#
# To guarantee requirement 1 even after stage 1 carves out ~1/7 as test, we
# give every class a generous number of class-pure groups and force a minimum
# row count per class. Within those bounds the generator still varies freely in:
#   - number of groups per class,
#   - number of rows per group,
#   - the (arbitrary, unsorted, sparse) group_id labels,
#   - row ordering,
#   - whether stratification uses `label` or a precomputed `label_idx`.
#
# Determinism (the property) must hold for ANY such dataset, independent of
# these choices -- so we let Hypothesis explore them.

# >= 8 groups/class keeps both KFold stages comfortably well-defined (stage 1
# n_splits=7 sees >= 8 groups per class; after test carve-out each class still
# retains enough groups for stage 2 n_splits=6).
_MIN_GROUPS_PER_CLASS = 8
_MAX_GROUPS_PER_CLASS = 12

# Minimum rows a class must contribute so that, even if some of its groups are
# assigned to the test fold, >= 6 rows survive for stage 2. With >= 10 rows per
# class and a ~1/7 test carve-out, the train+val remainder stays >= 6.
_MIN_ROWS_PER_CLASS = 10


@st.composite
def _grouped_labeled_df(draw):
    """Draw a cleaned-metadata-like DataFrame with group_id + label columns.

    Groups are class-pure (every row in a group shares one label), group_ids
    are arbitrary distinct integers in a shuffled order, and group sizes vary.
    Optionally includes a `label_idx` column so both stratification paths of
    make_splits (label_idx vs. encode-from-label) get exercised.
    """
    groups_per_class = {
        cls: draw(
            st.integers(min_value=_MIN_GROUPS_PER_CLASS, max_value=_MAX_GROUPS_PER_CLASS)
        )
        for cls in _CLASSES
    }

    # Distinct, deliberately non-contiguous & unsorted group ids: determinism
    # must not depend on group_id ordering or density.
    total_groups = sum(groups_per_class.values())
    candidate_ids = draw(
        st.lists(
            st.integers(min_value=0, max_value=10_000),
            min_size=total_groups,
            max_size=total_groups,
            unique=True,
        )
    )

    label2idx = {c: i for i, c in enumerate(_CLASSES)}

    rows = []
    gid_cursor = 0
    for cls in _CLASSES:
        n_groups = groups_per_class[cls]
        class_group_ids = candidate_ids[gid_cursor : gid_cursor + n_groups]
        gid_cursor += n_groups
        # Vary rows per group, then top up the smallest groups until the class
        # clears the per-class row floor both KFold stages require.
        rows_per_group = [draw(st.integers(min_value=1, max_value=4)) for _ in range(n_groups)]
        while sum(rows_per_group) < _MIN_ROWS_PER_CLASS:
            rows_per_group[rows_per_group.index(min(rows_per_group))] += 1
        for gid, n_rows in zip(class_group_ids, rows_per_group):
            for _ in range(n_rows):
                rows.append({"group_id": gid, "label": cls})

    df = pd.DataFrame(rows)

    # Shuffle row order so determinism cannot lean on input row ordering.
    perm = draw(st.permutations(list(range(len(df)))))
    df = df.iloc[list(perm)].reset_index(drop=True)

    include_label_idx = draw(st.booleans())
    if include_label_idx:
        df["label_idx"] = df["label"].map(label2idx)

    return df


_SEEDS = st.integers(min_value=0, max_value=2**31 - 1)


def _split_membership(result):
    """Map each row's (group_id, label) identity position to its split value.

    make_splits reindexes its output but preserves row order relative to a
    ``reset_index`` of the input, so comparing the ``split`` column
    position-by-position captures per-row membership.
    """
    return list(result["split"])


@settings(max_examples=100, deadline=None)
@given(df=_grouped_labeled_df(), seed=_SEEDS)
def test_make_splits_is_deterministic_for_same_seed(df, seed):
    """Running make_splits twice with the same seed on the same data yields
    identical per-row train/val/test membership (Property 2)."""
    first = make_splits(df, seed)
    second = make_splits(df, seed)

    # Same shape and same split column, row for row.
    assert list(first.columns) == list(second.columns)
    assert len(first) == len(second) == len(df)
    assert _split_membership(first) == _split_membership(second), (
        "make_splits produced different split membership across two runs with "
        f"the same seed={seed!r}"
    )

    # Guard against a vacuous pass: the split must actually assign all three
    # partitions a value from the expected vocabulary.
    assert set(first["split"]) <= {"train", "val", "test"}


@settings(max_examples=100, deadline=None)
@given(df=_grouped_labeled_df(), seed=_SEEDS)
def test_make_splits_does_not_mutate_input(df, seed):
    """make_splits is pure: it must not add a `split` column to the caller's
    frame, otherwise a second call sees different input (supporting Property 2's
    'deterministic function of the data' premise)."""
    before_cols = list(df.columns)
    make_splits(df, seed)
    assert list(df.columns) == before_cols, (
        "make_splits mutated its input DataFrame's columns"
    )
