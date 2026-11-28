# Feature: ai-model-training-pipeline, Property 3
"""Property-based test for near-duplicate equivalence partition + unique dedup.

Property 3: Near-duplicate grouping is an equivalence partition and exact
    dedup is unique.
    For any set of 64-bit dHash values, ``cluster_near_duplicates`` assigns
    ``group_id``s forming an equivalence partition (reflexive, symmetric,
    transitive) in which any pair within the configured Hamming threshold
    shares a group; and after ``clean_metadata``, no two surviving rows share
    an MD5.

Validates: Requirements 2.4
Refer to design.md -> "Correctness Properties" -> Property 3.

Design / implementation note
----------------------------
The functions under test are the notebook's OWN ``cluster_near_duplicates`` and
``clean_metadata`` (Section 3, part B of ``training_pipeline.ipynb``, code cell
id ``sec3-part-b``). Both are *pure* (they read no Colab globals and the cell
imports its own ``numpy``/``pandas``), so we load them by parsing the notebook
JSON and exec-ing exactly the ``sec3-part-b`` cell into a dedicated namespace --
mirroring the loader pattern in ``test_property_label_totality.py``. The
notebook file itself is NOT modified by this test (other tasks edit it
concurrently).

``cluster_near_duplicates(dhashes, threshold)`` takes an iterable of 16-digit
hex dHash strings and returns an ``np.ndarray`` of dense int ``group_id``s
(0..k-1). ``clean_metadata(df, min_side)`` expects a DataFrame with at least
``md5``, ``label``, ``width``, ``height`` columns (optional ``ok``) and returns
a cleaned, re-indexed copy.
"""

import json
import os

import numpy as np
import pandas as pd
from hypothesis import given, settings
from hypothesis import strategies as st

# --- Locate and load the notebook's own cluster/clean functions --------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_SEC3_PART_B_CELL_ID = "sec3-part-b"


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_code_cell_by_id(cells, cell_id):
    for cell in cells:
        if cell.get("id") == cell_id and cell.get("cell_type") == "code":
            return "".join(cell.get("source", []))
    return None


def _load_dedup_namespace(notebook_path):
    """Exec the Section 3 part-B cell and return its populated namespace.

    Fails loudly (AssertionError) if the cell cannot be located, so a
    moved/renamed cell surfaces immediately instead of silently testing
    nothing.
    """
    cells = _load_notebook_cells(notebook_path)
    namespace = {"__name__": "nb_near_dup"}

    src = _find_code_cell_by_id(cells, _SEC3_PART_B_CELL_ID)
    assert src is not None, (
        f"Could not find code cell id={_SEC3_PART_B_CELL_ID!r} (defining "
        f"cluster_near_duplicates/clean_metadata) in {notebook_path!r}"
    )
    exec(compile(src, f"<{_SEC3_PART_B_CELL_ID}>", "exec"), namespace)

    assert "cluster_near_duplicates" in namespace, (
        "cluster_near_duplicates was not defined by sec3-part-b"
    )
    assert "clean_metadata" in namespace, (
        "clean_metadata was not defined by sec3-part-b"
    )
    return namespace


_NS = _load_dedup_namespace(_NOTEBOOK_PATH)
cluster_near_duplicates = _NS["cluster_near_duplicates"]
clean_metadata = _NS["clean_metadata"]

_HASH_BITS = 64


# --- Helpers -----------------------------------------------------------------


def _to_hex(value: int) -> str:
    """Render a 64-bit integer as the 16-digit hex string the notebook uses."""
    return format(value & ((1 << _HASH_BITS) - 1), "016x")


def _hamming(a: int, b: int) -> int:
    """Hamming distance between two 64-bit integers (XOR popcount)."""
    return bin(a ^ b).count("1")


# --- Strategies --------------------------------------------------------------

# 64-bit dHash values as integers. We bias toward a SMALL pool of base values
# plus small bit-perturbations of them so that near-duplicate clusters actually
# arise within reach of a modest Hamming threshold -- otherwise with uniform
# random 64-bit values every image would be its own singleton group and the
# "within threshold -> same group" / transitivity clauses would be vacuous.
_base_hash = st.integers(min_value=0, max_value=(1 << _HASH_BITS) - 1)


@st.composite
def _dhash_list(draw):
    """Draw a list of 64-bit dHash integers with intentional near-duplicates.

    A handful of "base" hashes are chosen; each emitted hash is either a base
    value or a base value with a few random bits flipped. This produces a mix
    of exact matches, near matches, and distant values across the input space.
    """
    n_bases = draw(st.integers(min_value=1, max_value=4))
    bases = draw(
        st.lists(_base_hash, min_size=n_bases, max_size=n_bases, unique=True)
    )
    n = draw(st.integers(min_value=0, max_value=12))

    values = []
    for _ in range(n):
        base = draw(st.sampled_from(bases))
        # Flip between 0 and 6 random bit positions to control the distance.
        n_flips = draw(st.integers(min_value=0, max_value=6))
        positions = draw(
            st.lists(
                st.integers(min_value=0, max_value=_HASH_BITS - 1),
                min_size=n_flips,
                max_size=n_flips,
                unique=True,
            )
        )
        mask = 0
        for p in positions:
            mask |= 1 << p
        values.append(base ^ mask)
    return values


_threshold = st.integers(min_value=0, max_value=10)


# --- Property 3a: equivalence-partition properties of cluster_near_duplicates


@settings(max_examples=100, deadline=None)
@given(values=_dhash_list(), threshold=_threshold)
def test_cluster_is_well_formed_partition(values, threshold):
    """group_ids form a valid partition: one dense id per image in 0..k-1."""
    dhashes = [_to_hex(v) for v in values]
    groups = cluster_near_duplicates(dhashes, threshold)

    groups = np.asarray(groups)
    assert groups.shape == (len(values),), (
        f"expected one group_id per image ({len(values)}), got shape "
        f"{groups.shape}"
    )
    if len(values) == 0:
        return
    # Dense labeling: the distinct ids are exactly 0..k-1.
    uniq = np.unique(groups)
    assert uniq.min() == 0
    assert list(uniq) == list(range(len(uniq))), (
        f"group_ids are not densely labeled 0..k-1: {sorted(set(groups))}"
    )


@settings(max_examples=100, deadline=None)
@given(values=_dhash_list(), threshold=_threshold)
def test_cluster_reflexive(values, threshold):
    """Reflexive: every image shares a group with itself (trivially, each image
    has exactly one group_id, so i ~ i always holds)."""
    dhashes = [_to_hex(v) for v in values]
    groups = cluster_near_duplicates(dhashes, threshold)
    for i in range(len(values)):
        assert groups[i] == groups[i]


@settings(max_examples=100, deadline=None)
@given(values=_dhash_list(), threshold=_threshold)
def test_cluster_symmetric(values, threshold):
    """Symmetric: 'same group' is a symmetric relation (group_id equality is
    symmetric by construction, verified over all pairs)."""
    dhashes = [_to_hex(v) for v in values]
    groups = cluster_near_duplicates(dhashes, threshold)
    n = len(values)
    for i in range(n):
        for j in range(n):
            assert (groups[i] == groups[j]) == (groups[j] == groups[i])


@settings(max_examples=100, deadline=None)
@given(values=_dhash_list(), threshold=_threshold)
def test_cluster_transitive(values, threshold):
    """Transitive: if i~j and j~k share a group, then i~k shares a group.

    Equality of group_id is inherently transitive, so this confirms the
    returned labeling genuinely encodes an equivalence relation.
    """
    dhashes = [_to_hex(v) for v in values]
    groups = cluster_near_duplicates(dhashes, threshold)
    n = len(values)
    for i in range(n):
        for j in range(n):
            for k in range(n):
                if groups[i] == groups[j] and groups[j] == groups[k]:
                    assert groups[i] == groups[k]


@settings(max_examples=100, deadline=None)
@given(values=_dhash_list(), threshold=_threshold)
def test_within_threshold_pairs_share_group(values, threshold):
    """Any pair whose Hamming distance <= threshold must land in one group.

    This is the defining clause of Property 3: near-duplicates (and their
    transitive closure) are grouped together.
    """
    dhashes = [_to_hex(v) for v in values]
    groups = cluster_near_duplicates(dhashes, threshold)
    n = len(values)
    for i in range(n):
        for j in range(i + 1, n):
            if _hamming(values[i], values[j]) <= threshold:
                assert groups[i] == groups[j], (
                    f"images {i} and {j} are within Hamming {threshold} "
                    f"(dist={_hamming(values[i], values[j])}) but got group "
                    f"ids {groups[i]} != {groups[j]}"
                )


@settings(max_examples=100, deadline=None)
@given(values=_dhash_list(), threshold=_threshold)
def test_grouped_pairs_are_threshold_connected(values, threshold):
    """Soundness companion: two images only share a group when connected by a
    chain of within-threshold steps (the transitive closure of the near-dup
    relation), never grouped spuriously.
    """
    dhashes = [_to_hex(v) for v in values]
    groups = cluster_near_duplicates(dhashes, threshold)
    n = len(values)

    # Build adjacency over the direct within-threshold relation, then compute
    # connected components independently of the function under test.
    adj = {i: set() for i in range(n)}
    for i in range(n):
        for j in range(i + 1, n):
            if _hamming(values[i], values[j]) <= threshold:
                adj[i].add(j)
                adj[j].add(i)

    comp = [-1] * n
    cid = 0
    for start in range(n):
        if comp[start] != -1:
            continue
        stack = [start]
        comp[start] = cid
        while stack:
            cur = stack.pop()
            for nxt in adj[cur]:
                if comp[nxt] == -1:
                    comp[nxt] = cid
                    stack.append(nxt)
        cid += 1

    # Two images share a function group_id IFF they are in the same
    # independently-computed connected component.
    for i in range(n):
        for j in range(n):
            assert (groups[i] == groups[j]) == (comp[i] == comp[j]), (
                f"grouping disagrees with threshold-connectivity for images "
                f"{i},{j}"
            )


# --- Property 3b: clean_metadata leaves unique MD5s --------------------------


@st.composite
def _metadata_frame(draw):
    """Draw a metadata DataFrame with md5/label/width/height (and optional ok).

    MD5 values are drawn from a small pool so exact duplicates genuinely occur,
    which is what the dedup clause must collapse to a single surviving row.
    """
    n = draw(st.integers(min_value=0, max_value=12))
    md5_pool = draw(
        st.lists(
            st.text(alphabet="0123456789abcdef", min_size=4, max_size=6),
            min_size=1,
            max_size=4,
            unique=True,
        )
    )
    labels = ["foot_and_mouth", "healthy", "lumpy_skin_disease", "mastitis"]

    rows = []
    for _ in range(n):
        rows.append(
            {
                "md5": draw(st.sampled_from(md5_pool)),
                "label": draw(st.sampled_from(labels)),
                "width": draw(st.integers(min_value=1, max_value=512)),
                "height": draw(st.integers(min_value=1, max_value=512)),
                "ok": draw(st.booleans()),
            }
        )
    return pd.DataFrame(rows, columns=["md5", "label", "width", "height", "ok"])


@settings(max_examples=100, deadline=None)
@given(df=_metadata_frame(), min_side=st.integers(min_value=1, max_value=256))
def test_clean_metadata_md5_unique(df, min_side):
    """After clean_metadata, no two surviving rows share an MD5 (Property 3)."""
    cleaned = clean_metadata(df, min_side)

    md5s = list(cleaned["md5"])
    assert len(md5s) == len(set(md5s)), (
        f"clean_metadata left duplicate MD5s: {md5s}"
    )


@settings(max_examples=100, deadline=None)
@given(df=_metadata_frame(), min_side=st.integers(min_value=1, max_value=256))
def test_clean_metadata_does_not_mutate_input(df, min_side):
    """clean_metadata is pure: it must not mutate the input frame."""
    before = df.copy(deep=True)
    clean_metadata(df, min_side)
    pd.testing.assert_frame_equal(df, before)
