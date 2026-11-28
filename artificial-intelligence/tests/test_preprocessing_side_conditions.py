"""Unit tests for Inline Preprocessing side-conditions (Task 6.4).

These example/edge-case tests cover three preprocessing side-conditions that
sit alongside the property-based tests for Section 3 of
``training_pipeline.ipynb``:

* **Requirement 2.1 — data-root discovery.** ``find_data_root`` must locate the
  dataset root when the expected class-folder structure (a folder holding both
  a ``healthy`` and a ``lumpy`` subfolder) is present somewhere under the search
  root, and must raise ``FileNotFoundError`` when no such structure exists.

* **Requirement 2.9 — artifact independence.** Inline_Preprocessing must NOT
  read the CSV / label-map / class-weight / normalization artifact files that
  the preprocessing notebook (``datapreprocess.ipynb``) produces. We assert this
  two ways: (1) ``find_data_root`` + ``build_metadata`` succeed on a temp tree
  containing ONLY images and none of those artifact files, and (2) the Section 3
  source text does not reference reading any such artifact file.

* **Requirement 2.11 — train-only augmentation.** ``build_transforms`` returns a
  ``(train_tf, eval_tf)`` pair where the TRAIN transform contains random
  augmentation ops (RandomResizedCrop / RandomHorizontalFlip / RandomRotation /
  ColorJitter) while the EVAL transform contains only deterministic resize +
  normalize (no ``Random*`` ops).

Design / implementation note
----------------------------
The functions under test are the notebook's OWN definitions:

* ``find_data_root`` / ``build_metadata`` live in the Section 3 part-A cell
  (code cell id ``sec3-part-a``). ``build_metadata`` references the canonical
  ``CLASSES`` / ``label2idx`` defined in the Section 0 cell, so we exec that
  cell first (seeding a minimal ``CONFIG`` so its ``num_classes`` assertion
  passes), mirroring the existing ``test_property_label_totality.py`` loader.
* ``build_transforms`` lives in the Section 3 part-C cell (code cell id
  ``sec3-part-c``). That cell imports ``torch`` / ``torchvision`` at module top,
  so the transform test is guarded with ``pytest.importorskip`` and skips
  gracefully when those are absent. The ``find_data_root`` /
  artifact-independence tests need no torch and always run.

The notebook file itself is NOT modified by this test (other tasks edit it
concurrently); we only parse its JSON and exec the needed cells.
"""

import json
import os

import pytest

# --- Locate the notebook and the cells we need -------------------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_SEC3_PART_A_CELL_ID = "sec3-part-a"  # find_data_root, build_metadata, infer_label
_SEC3_PART_C_CELL_ID = "sec3-part-c"  # build_transforms, CattleDataset, loaders
_CLASSES_MARKER = "CLASSES = ["  # Section 0 cell defining the fixed class order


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


# --- Load the Section 3 part-A namespace (find_data_root, build_metadata) -----


def _load_part_a_namespace(notebook_path):
    """Exec the Section 0 (CLASSES) + Section 3 part-A cells into one namespace.

    Fails loudly (AssertionError) if either cell cannot be located, so a
    moved/renamed cell surfaces immediately instead of silently testing nothing.
    """
    cells = _load_notebook_cells(notebook_path)

    # Minimal CONFIG so the Section 0 cell's `num_classes` assertion passes
    # without pulling in the real (Colab-only) Config Block.
    namespace = {
        "__name__": "nb_preprocessing_side_conditions",
        "CONFIG": {"num_classes": 4},
    }

    classes_src = _find_code_cell_by_marker(cells, _CLASSES_MARKER)
    assert classes_src is not None, (
        f"Could not find the CLASSES/label2idx cell (marker {_CLASSES_MARKER!r}) "
        f"in {notebook_path!r}"
    )
    exec(compile(classes_src, "<section0-classes>", "exec"), namespace)

    part_a_src = _find_code_cell_by_id(cells, _SEC3_PART_A_CELL_ID)
    assert part_a_src is not None, (
        f"Could not find code cell id={_SEC3_PART_A_CELL_ID!r} "
        f"(defining find_data_root/build_metadata) in {notebook_path!r}"
    )
    exec(compile(part_a_src, f"<{_SEC3_PART_A_CELL_ID}>", "exec"), namespace)

    for name in ("find_data_root", "build_metadata", "IMG_EXTS"):
        assert name in namespace, f"{name} was not defined by {_SEC3_PART_A_CELL_ID}"
    return namespace


_PART_A_NS = _load_part_a_namespace(_NOTEBOOK_PATH)
find_data_root = _PART_A_NS["find_data_root"]
build_metadata = _PART_A_NS["build_metadata"]
CLASSES = _PART_A_NS["CLASSES"]

_EXPECTED_CLASSES = {"foot_and_mouth", "healthy", "lumpy_skin_disease", "mastitis"}
assert set(CLASSES) == _EXPECTED_CLASSES, (
    f"Notebook CLASSES {CLASSES!r} do not match the four expected classes"
)


# --- Image helpers -----------------------------------------------------------


def _write_tiny_png(path, color=(128, 64, 32)):
    """Write a tiny valid RGB PNG at ``path`` (parent dir must exist)."""
    from PIL import Image

    Image.new("RGB", (4, 4), color=color).save(path, format="PNG")


# =============================================================================
# Requirement 2.1 — find_data_root on trees WITH and WITHOUT the structure
# =============================================================================


def test_find_data_root_returns_folder_with_expected_structure(tmp_path):
    """A tree whose data root holds both a ``healthy`` and a ``lumpy`` subfolder
    is discovered, and the returned path is the folder that contains them."""
    data_root = tmp_path / "download" / "cattle_dataset"
    (data_root / "healthy").mkdir(parents=True)
    (data_root / "lumpy_skin_disease").mkdir(parents=True)
    (data_root / "foot_and_mouth").mkdir(parents=True)
    (data_root / "mastitis").mkdir(parents=True)

    found = find_data_root(tmp_path / "download")

    assert os.path.realpath(str(found)) == os.path.realpath(str(data_root)), (
        f"find_data_root returned {found!r}, expected {data_root!r}"
    )


def test_find_data_root_discovers_nested_structure(tmp_path):
    """The structure may be nested several levels under the search root; the
    walk still finds the folder that directly contains healthy + lumpy."""
    nested = tmp_path / "a" / "b" / "c" / "data"
    (nested / "Healthy_Cattle").mkdir(parents=True)
    (nested / "Lumpy_Skin_Disease").mkdir(parents=True)

    found = find_data_root(tmp_path)

    assert os.path.realpath(str(found)) == os.path.realpath(str(nested))


def test_find_data_root_raises_when_structure_absent(tmp_path):
    """A tree lacking the expected class-folder structure raises
    FileNotFoundError (Req 2.1)."""
    # Folders that look plausible but never pair healthy+lumpy together.
    (tmp_path / "healthy").mkdir()
    (tmp_path / "foot_and_mouth").mkdir()
    (tmp_path / "random_other").mkdir()

    with pytest.raises(FileNotFoundError):
        find_data_root(tmp_path)


def test_find_data_root_raises_on_empty_tree(tmp_path):
    """An empty search root has no matching structure and raises."""
    with pytest.raises(FileNotFoundError):
        find_data_root(tmp_path)


# =============================================================================
# Requirement 2.9 — artifact independence
# =============================================================================

# The artifact files produced by the preprocessing notebook that
# Inline_Preprocessing must NOT read. Filenames mirror the standard outputs of a
# preprocessing stage (metadata CSV, label map, class weights, normalization
# stats). If preprocessing ever started reading one of these, it would show up
# as a reference in the Section 3 source.
_FORBIDDEN_ARTIFACT_BASENAMES = [
    "metadata.csv",
    "label_map.json",
    "class_weights.json",
    "class_weights.npy",
    "norm_stats.json",
    "normalization.json",
    "mean_std.json",
]


def test_preprocessing_succeeds_with_only_images_present(tmp_path):
    """``find_data_root`` + ``build_metadata`` work on a dir containing ONLY
    images — none of the preprocessing-notebook artifact files are present —
    proving the preprocessing path does not depend on those artifacts (Req 2.9).
    """
    data_root = tmp_path / "images_only"
    class_dirs = {
        "healthy": "healthy",
        "lumpy_skin_disease": "lumpy_skin_disease",
        "foot_and_mouth": "foot_and_mouth",
        "mastitis": "mastitis",
    }
    expected_rows = 0
    for folder in class_dirs.values():
        d = data_root / folder
        d.mkdir(parents=True)
        for i in range(2):
            _write_tiny_png(d / f"img_{i}.png")
            expected_rows += 1

    # Sanity: none of the forbidden artifact files exist anywhere in the tree.
    present = {
        name
        for _dp, _dn, files in os.walk(data_root)
        for name in files
        if name in _FORBIDDEN_ARTIFACT_BASENAMES
    }
    assert not present, f"test setup unexpectedly created artifact files: {present}"

    found_root = find_data_root(tmp_path)
    df = build_metadata(found_root)

    # Preprocessing produced a complete metadata table purely from the images.
    assert len(df) == expected_rows, (
        f"expected {expected_rows} image rows, got {len(df)}"
    )
    assert set(df["label"]) == _EXPECTED_CLASSES, (
        f"labels {set(df['label'])!r} should cover all four classes"
    )
    # Every row maps to exactly one of the four classes (no artifact needed).
    assert df["label"].isin(list(_EXPECTED_CLASSES)).all()


def test_section3_source_does_not_read_preprocessing_artifacts():
    """The Section 3 source text does not reference reading any CSV / label-map /
    class-weight / normalization artifact file (Req 2.9, negative statement).

    This is a structural guard: the defining property of Inline_Preprocessing is
    independence from externally generated artifacts, so the source must not
    call readers like ``read_csv`` / ``np.load`` against those artifacts nor name
    the artifact files at all.
    """
    cells = _load_notebook_cells(_NOTEBOOK_PATH)
    part_a = _find_code_cell_by_id(cells, _SEC3_PART_A_CELL_ID) or ""
    part_c = _find_code_cell_by_id(cells, _SEC3_PART_C_CELL_ID) or ""
    assert part_a, f"missing cell {_SEC3_PART_A_CELL_ID!r}"
    assert part_c, f"missing cell {_SEC3_PART_C_CELL_ID!r}"
    combined = part_a + "\n" + part_c
    lowered = combined.lower()

    # 1. None of the artifact filenames appear in the preprocessing source.
    for basename in _FORBIDDEN_ARTIFACT_BASENAMES:
        assert basename.lower() not in lowered, (
            f"Section 3 source references the preprocessing artifact "
            f"{basename!r}; Inline_Preprocessing must not read it (Req 2.9)"
        )

    # 2. No artifact-reading calls (reading CSV / numpy dumps from disk). The
    #    preprocessing path reads image bytes only, never a prebuilt table.
    for reader in ("read_csv", "read_parquet", "np.load", "numpy.load"):
        assert reader not in combined, (
            f"Section 3 source calls {reader!r}, which would read a prebuilt "
            f"artifact; Inline_Preprocessing must regenerate everything inline "
            f"(Req 2.9)"
        )


# =============================================================================
# Requirement 2.11 — augmentation present in TRAIN transform, absent in EVAL
# =============================================================================


def _flatten_transform_names(compose):
    """Return the list of transform class names inside a ``Compose`` (recursing
    into any nested Compose), so we can inspect which ops are present."""
    names = []
    for t in getattr(compose, "transforms", []):
        if hasattr(t, "transforms"):
            names.extend(_flatten_transform_names(t))
        else:
            names.append(type(t).__name__)
    return names


def test_train_transform_augments_but_eval_is_deterministic(tmp_path):
    """The TRAIN transform contains random augmentation ops while the EVAL
    transform contains only deterministic resize + normalize (Req 2.11).

    Requires torch/torchvision (the part-C cell imports them at module top);
    skips gracefully when they are absent so the artifact-independence and
    find_data_root tests still run in a torch-free venv.
    """
    pytest.importorskip("torch", reason="build_transforms needs torch")
    pytest.importorskip("torchvision", reason="build_transforms needs torchvision")

    cells = _load_notebook_cells(_NOTEBOOK_PATH)
    part_c_src = _find_code_cell_by_id(cells, _SEC3_PART_C_CELL_ID)
    assert part_c_src is not None, (
        f"Could not find code cell id={_SEC3_PART_C_CELL_ID!r} "
        f"(defining build_transforms) in {_NOTEBOOK_PATH!r}"
    )
    ns = {"__name__": "nb_side_conditions_transforms"}
    exec(compile(part_c_src, f"<{_SEC3_PART_C_CELL_ID}>", "exec"), ns)
    assert "build_transforms" in ns, "build_transforms not defined by sec3-part-c"
    build_transforms = ns["build_transforms"]

    mean = (0.5, 0.5, 0.5)
    std = (0.25, 0.25, 0.25)
    train_tf, eval_tf = build_transforms(224, mean, std)

    train_ops = _flatten_transform_names(train_tf)
    eval_ops = _flatten_transform_names(eval_tf)

    # TRAIN: the expected random augmentation ops are all present (Req 2.11).
    expected_random_ops = {
        "RandomResizedCrop",
        "RandomHorizontalFlip",
        "RandomRotation",
        "ColorJitter",
    }
    missing = expected_random_ops - set(train_ops)
    assert not missing, (
        f"train transform is missing augmentation ops {missing}; "
        f"present ops: {train_ops}"
    )

    # EVAL: NO random augmentation op of any kind (deterministic only).
    eval_random_ops = [
        name
        for name in eval_ops
        if name.startswith("Random") or name == "ColorJitter"
    ]
    assert not eval_random_ops, (
        f"eval transform must be deterministic but contains random ops "
        f"{eval_random_ops}; present ops: {eval_ops}"
    )

    # EVAL still resizes and normalizes (deterministic pipeline, Req 2.12).
    assert "Resize" in eval_ops, f"eval transform should resize; got {eval_ops}"
    assert "Normalize" in eval_ops, (
        f"eval transform should normalize; got {eval_ops}"
    )
