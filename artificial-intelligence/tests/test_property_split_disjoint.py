# Feature: ai-model-training-pipeline, Property 1
"""Property-based test for split group disjointness (no leakage).

Property 1: Split group disjointness (no leakage).
    For any cleaned, labeled, group-tagged dataset, the ``train``, ``val`` and
    ``test`` ``group_id`` sets produced by ``make_splits`` are pairwise disjoint
    (no source/near-duplicate group appears in more than one split).

Validates: Requirements 2.5
Refer to design.md -> "Correctness Properties" -> Property 1.

Design / implementation note
----------------------------
The function under test is the notebook's OWN ``make_splits`` (Section 3,
part B2 of ``training_pipeline.ipynb``, code cell id
``sec3-part-b2-make-splits``). Per the design it assigns a ``split`` column via
two-stage ``StratifiedGroupKFold(random_state=seed)`` keyed on ``group_id``
(test carved out first, then val), and asserts the train/val/test ``group_id``
sets are pairwise disjoint, raising ``SplitLeakageError`` on any leakage.

``make_splits`` reads no Colab globals (it imports numpy/pandas/sklearn at the
top of its own cell), so we load it by parsing the notebook JSON and exec-ing
exactly the ``sec3-part-b2-make-splits`` cell into a dedicated namespace. The
notebook file itself is NOT modified by this test (other tasks edit it
concurrently). This test is CPU-only and needs numpy/pandas/scikit-learn.
"""

import json
import os

import pandas as pd
from hypothesis import given, settings
from hypothesis import strategies as st

# --- Locate and load the notebook's own make_splits --------------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
# Section 3 part-B2 cell carries this stable id; it is the single source
# defining the group-aware splitter.
_SEC3_PART_B2_CELL_ID = "sec3-part-b2-make-splits"

# The pipeline's fixed four-class vocabulary (Section 0). The split target is
# stratified per class, so synthetic frames draw labels from these four.
_CLASSES = ["foot_and_mouth", "healthy", "lumpy_skin_disease", "mastitis"]
_NUM_CLASSES = len(_CLASSES)


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_code_cell_by_id(cells, cell_id):
    for cell in cells:
        if cell.get("id") == cell_id and cell.get("cell_type") == "code":
            return "".join(cell.get("source", []))
    return None


def _load_split_namespace(notebook_path):
    """Exec the Section 3 part-B2 (make_splits) cell and return its namespace.

    Fails loudly (AssertionError) if the cell cannot be located, so a
    moved/renamed cell surfaces immediately instead of silently testing
    nothing.
    """
    cells = _load_notebook_cells(notebook_path)
    namespace = {"__name__": "nb_split_disjoint"}

    make_splits_src = _find_code_cell_by_id(cells, _SEC3_PART_B2_CELL_ID)
    assert make_splits_src is not None, (
        f"Could not find code cell id={_SEC3_PART_B2_CELL_ID!r} "
        f"(defining make_splits) in {notebook_path!r}"
    )
    exec(compile(make_splits_src, f"<{_SEC3_PART_B2_CELL_ID}>", "exec"), namespace)

    assert "make_splits" in namespace, (
        "make_splits was not defined by sec3-part-b2-make-splits"
    )
    return namespace


_NS = _load_split_namespace(_NOTEBOOK_PATH)
make_splits = _NS["make_splits"]


# --- Synthetic grouped, labeled dataset strategy -----------------------------
#
# StratifiedGroupKFold needs, per class, enough DISTINCT groups to populate all
# requested folds (7 for the test stage, 6 for the val stage). To keep every
# generated frame splittable we build the frame group-first: for each of the
# four classes we draw a number of groups, each group gets a number of member
# rows (near-duplicates sharing the same group_id), and all rows in a group
# share the group's class. This guarantees:
#   - every group_id maps to exactly one class (so stratification is coherent),
#   - group_id is the only cross-split key, which is exactly what Property 1
#     constrains.
#
# group_id is kept GLOBALLY UNIQUE across classes (a dense running counter) to
# mirror union-find output (`cluster_near_duplicates` returns 0..k-1 ids), and
# to make "a group appears in >1 split" a meaningful, checkable event.

# Per class we need >= 7 groups for the first (n_splits=7) stage to have one
# group per fold; 8 gives a little slack so the val stage (over the ~6/7
# remainder) also always has enough groups. Draw 8..14 groups per class.
_MIN_GROUPS_PER_CLASS = 8
_MAX_GROUPS_PER_CLASS = 14


@st.composite
def _grouped_labeled_frame(draw):
    """Draw a cleaned/labeled/group-tagged DataFrame fit for ``make_splits``.

    Columns produced: ``group_id`` (int, globally unique per source group),
    ``label`` (one of the four classes) and ``label_idx`` (its index). Each
    group's rows all share one class, so ``group_id`` partitions the frame by
    class — the precondition the group-aware splitter assumes.
    """
    rows = []
    next_group_id = 0

    for class_idx, label in enumerate(_CLASSES):
        n_groups = draw(
            st.integers(
                min_value=_MIN_GROUPS_PER_CLASS, max_value=_MAX_GROUPS_PER_CLASS
            )
        )
        for _ in range(n_groups):
            gid = next_group_id
            next_group_id += 1
            # Each near-duplicate group has 1..3 member images.
            n_members = draw(st.integers(min_value=1, max_value=3))
            for _ in range(n_members):
                rows.append(
                    {
                        "group_id": gid,
                        "label": label,
                        "label_idx": class_idx,
                    }
                )

    # Shuffle row order so the splitter cannot rely on incidental ordering;
    # a permutation of the row index is drawn from hypothesis.
    df = pd.DataFrame(rows)
    perm = draw(st.permutations(list(range(len(df)))))
    df = df.iloc[perm].reset_index(drop=True)
    return df


# A fixed small pool of seeds: the disjointness guarantee must hold for any
# seed, so we let hypothesis vary it alongside the frame.
_seed_strategy = st.integers(min_value=0, max_value=2**31 - 1)


@settings(max_examples=100, deadline=None)
@given(df=_grouped_labeled_frame(), seed=_seed_strategy)
def test_split_group_sets_are_pairwise_disjoint(df, seed):
    """For any grouped/labeled dataset and seed, the train/val/test group_id
    sets produced by ``make_splits`` are pairwise disjoint (Property 1)."""
    out = make_splits(df, seed)

    # Every row must land in exactly one of the three splits.
    assigned = set(out["split"].unique())
    assert assigned <= {"train", "val", "test"}, (
        f"make_splits produced unexpected split labels: {assigned}"
    )

    g_train = set(out.loc[out["split"] == "train", "group_id"])
    g_val = set(out.loc[out["split"] == "val", "group_id"])
    g_test = set(out.loc[out["split"] == "test", "group_id"])

    # Pairwise disjointness: no group_id straddles two splits (no leakage).
    assert g_train.isdisjoint(g_val), (
        f"group_id leak between train and val: {sorted(g_train & g_val)}"
    )
    assert g_train.isdisjoint(g_test), (
        f"group_id leak between train and test: {sorted(g_train & g_test)}"
    )
    assert g_val.isdisjoint(g_test), (
        f"group_id leak between val and test: {sorted(g_val & g_test)}"
    )


@settings(max_examples=100, deadline=None)
@given(df=_grouped_labeled_frame(), seed=_seed_strategy)
def test_split_preserves_all_groups_and_rows(df, seed):
    """Supporting invariant: the split partitions the data without losing or
    duplicating groups -- the union of the three group sets equals the input
    groups, so disjointness is a true partition rather than a dropped-group
    artifact."""
    out = make_splits(df, seed)

    # No rows lost or added, and every row got a split assignment.
    assert len(out) == len(df)
    assert (out["split"] != "").all(), "some rows were left without a split"

    g_train = set(out.loc[out["split"] == "train", "group_id"])
    g_val = set(out.loc[out["split"] == "val", "group_id"])
    g_test = set(out.loc[out["split"] == "test", "group_id"])

    assert g_train | g_val | g_test == set(df["group_id"]), (
        "the union of split group_id sets does not cover all input groups"
    )
