# Feature: ai-model-training-pipeline — self-tests for the companion harness (Task 15.1)
"""Light self-tests for ``notebook_harness``.

These verify the harness can:
  * parse the notebook and look up cells by id and by marker;
  * exec the Section 0 Config Block to expose ``CONFIG`` / ``CLASSES`` /
    ``label2idx`` / ``idx2label``;
  * load a torch-free pure function (``infer_label`` from Section 3 part A) via
    ``load_pipeline_namespace`` without a real torch install;
  * surface a clear error when a selector cannot be resolved.

The notebook file is only read, never modified.
"""

import pytest

import notebook_harness as H


# --- Notebook loading + cell lookup -----------------------------------------


def test_load_notebook_returns_cells():
    nb = H.load_notebook()
    assert isinstance(nb, dict)
    cells = nb.get("cells")
    assert isinstance(cells, list) and cells, "notebook should contain cells"


def test_cell_source_by_id_finds_known_cell():
    nb = H.load_notebook()
    src = H.cell_source_by_id(nb, "sec3-part-a")
    assert src is not None
    assert "def infer_label" in src


def test_cell_source_by_id_missing_returns_none():
    nb = H.load_notebook()
    assert H.cell_source_by_id(nb, "no-such-cell-id") is None


def test_cell_source_by_marker_finds_config_and_classes():
    nb = H.load_notebook()
    config_src = H.cell_source_by_marker(nb, "CONFIG = {")
    classes_src = H.cell_source_by_marker(nb, "CLASSES = [")
    assert config_src is not None and "CONFIG = {" in config_src
    assert classes_src is not None and "CLASSES = [" in classes_src


def test_cell_source_by_marker_missing_returns_none():
    nb = H.load_notebook()
    assert H.cell_source_by_marker(nb, "this marker does not exist anywhere") is None


# --- Config Block exposure ---------------------------------------------------


def test_load_pipeline_namespace_exposes_config_and_label_map():
    ns = H.load_pipeline_namespace()
    assert "CONFIG" in ns and isinstance(ns["CONFIG"], dict)
    assert ns["CONFIG"]["num_classes"] == 4
    assert ns["CLASSES"] == [
        "foot_and_mouth",
        "healthy",
        "lumpy_skin_disease",
        "mastitis",
    ]
    # label2idx / idx2label are consistent inverses over the four classes.
    assert ns["label2idx"] == {c: i for i, c in enumerate(ns["CLASSES"])}
    assert ns["idx2label"] == {i: c for c, i in ns["label2idx"].items()}


# --- Loading a torch-free pure function via a friendly section key ----------


def test_load_pipeline_namespace_loads_infer_label():
    """Section 3 part A's ``infer_label`` loads with CONFIG/CLASSES available,
    and behaves per the design's mapping rules."""
    ns = H.load_pipeline_namespace(sections=["section3_part_a"], torch_stub=True)
    assert "infer_label" in ns and callable(ns["infer_label"])

    infer_label = ns["infer_label"]
    assert infer_label("healthy", "") == "healthy"
    assert infer_label("Lumpy_Skin_Disease", "") == "lumpy_skin_disease"
    assert infer_label("Foot_and_Mouth", "") == "foot_and_mouth"
    assert infer_label("Mastitis_Dataset", "positive") == "mastitis"
    # Mastitis benign subpath re-routes to healthy.
    assert infer_label("Mastitis_Dataset", "normal") == "healthy"


# --- exec_cells directly with raw tuple selectors ---------------------------


def test_exec_cells_accepts_tuple_selectors():
    ns = H.exec_cells(
        [("marker", "CONFIG = {"), ("marker", "CLASSES = [")],
    )
    assert ns["CONFIG"]["num_classes"] == 4
    assert "CLASSES" in ns


# --- Error surfacing ---------------------------------------------------------


def test_unknown_section_key_raises():
    with pytest.raises(KeyError):
        H.load_pipeline_namespace(sections=["section_does_not_exist"])


def test_unresolvable_selector_raises():
    with pytest.raises(AssertionError):
        H.exec_cells([("id", "definitely-not-a-real-cell-id")])
