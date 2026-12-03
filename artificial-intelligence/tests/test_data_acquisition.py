"""Integration/smoke tests for Data Acquisition (Task 3.3).

These example-based tests exercise Section 2 of ``training_pipeline.ipynb``
(code cells ``69613f56`` for credential/configure and ``sec2-download-verify``
for download/verify). They assert the three failure modes each name the correct
``DataAcquisitionError.step`` and that a failed download leaves
``Download_Directory`` untouched.

* **Req 1.3 / 1.4 — credential read.** ``read_kaggle_credential`` must raise
  ``DataAcquisitionError(step="credential")`` when Colab Secrets
  (``google.colab.userdata``) is unavailable OR a required secret is missing.

* **Req 1.5 / 1.7 — download atomicity.** ``download_dataset`` downloads+unzips
  to a temp location and only promotes into ``Download_Directory`` on success.
  On failure it raises ``DataAcquisitionError(step="download")`` and leaves the
  pre-existing ``Download_Directory`` contents unchanged, with no temp dirs
  leftover. On success it promotes files from temp into the download dir.

* **Req 1.6 / 1.7 — verification.** ``verify_dataset`` is read-only; it raises
  ``DataAcquisitionError(step="verification")`` on an empty / missing-structure
  directory and returns the discovered data root for a healthy tree.

Design / implementation note
----------------------------
The functions under test are the notebook's OWN definitions. The credential
cell (``69613f56``) imports ``json`` / ``os`` / ``pathlib.Path`` and defines
``DataAcquisitionError`` + ``read_kaggle_credential`` + ``configure_kaggle_client``.
The download/verify cell (``sec2-download-verify``) adds ``shutil`` / ``tempfile``
and references the ``os`` imported by the first cell. Both cells are therefore
exec-ed into ONE shared namespace, mirroring the loader pattern used by the
existing Section-1/Section-3 tests. These functions are torch-free, so no
``importorskip("torch")`` is needed.

The notebook file itself is NOT modified by this test.
"""

import json
import os

import pytest

# --- Locate the notebook and the Section 2 cells we need ---------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_SEC2_CREDENTIAL_CELL_ID = "69613f56"  # DataAcquisitionError, read_kaggle_credential, configure_kaggle_client
_SEC2_DOWNLOAD_CELL_ID = "sec2-download-verify"  # download_dataset, verify_dataset


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_code_cell_by_id(cells, cell_id):
    for cell in cells:
        if cell.get("id") == cell_id and cell.get("cell_type") == "code":
            return "".join(cell.get("source", []))
    return None


def _load_section2_namespace(notebook_path):
    """Exec the two Section 2 cells into one shared namespace.

    The credential cell is exec-ed first (it imports json/os/pathlib and defines
    the shared ``DataAcquisitionError``); the download/verify cell is exec-ed
    into the SAME namespace so it inherits ``os`` and the error type. Fails
    loudly if either cell is missing so a moved/renamed cell surfaces at once.
    """
    cells = _load_notebook_cells(notebook_path)
    namespace = {"__name__": "nb_data_acquisition"}

    cred_src = _find_code_cell_by_id(cells, _SEC2_CREDENTIAL_CELL_ID)
    assert cred_src is not None, (
        f"Could not find code cell id={_SEC2_CREDENTIAL_CELL_ID!r} "
        f"(credential/configure) in {notebook_path!r}"
    )
    exec(compile(cred_src, f"<{_SEC2_CREDENTIAL_CELL_ID}>", "exec"), namespace)

    dl_src = _find_code_cell_by_id(cells, _SEC2_DOWNLOAD_CELL_ID)
    assert dl_src is not None, (
        f"Could not find code cell id={_SEC2_DOWNLOAD_CELL_ID!r} "
        f"(download/verify) in {notebook_path!r}"
    )
    exec(compile(dl_src, f"<{_SEC2_DOWNLOAD_CELL_ID}>", "exec"), namespace)

    for name in (
        "DataAcquisitionError",
        "read_kaggle_credential",
        "configure_kaggle_client",
        "download_dataset",
        "verify_dataset",
    ):
        assert name in namespace, (
            f"{name} was not defined by the Section 2 cells of {notebook_path!r}"
        )
    return namespace


_SEC2 = _load_section2_namespace(_NOTEBOOK_PATH)
DataAcquisitionError = _SEC2["DataAcquisitionError"]
read_kaggle_credential = _SEC2["read_kaggle_credential"]
download_dataset = _SEC2["download_dataset"]
verify_dataset = _SEC2["verify_dataset"]


# --- Helpers -----------------------------------------------------------------


def _write_tiny_png(path, color=(128, 64, 32)):
    """Write a tiny valid RGB PNG at ``path`` (parent dir must exist)."""
    from PIL import Image

    Image.new("RGB", (4, 4), color=color).save(str(path), format="PNG")


def _build_healthy_tree(root):
    """Create a dataset tree under ``root`` with the expected class structure
    (a folder holding both ``healthy`` and ``lumpy`` subfolders) + one image."""
    data_root = root / "cattle_dataset"
    (data_root / "healthy").mkdir(parents=True)
    (data_root / "lumpy_skin_disease").mkdir(parents=True)
    _write_tiny_png(data_root / "healthy" / "cow1.png")
    return data_root


# =============================================================================
# Req 1.3 / 1.4 — read_kaggle_credential raises step="credential"
# =============================================================================


def test_read_credential_raises_when_colab_unavailable():
    """Outside Colab, ``from google.colab import userdata`` fails and the
    function raises DataAcquisitionError(step="credential") (Req 1.3, 1.7).

    In this CPU test environment ``google.colab`` is genuinely absent, so the
    import failure path is taken without any patching.
    """
    with pytest.raises(DataAcquisitionError) as excinfo:
        read_kaggle_credential()
    assert excinfo.value.step == "credential"


def test_read_credential_raises_when_secret_missing(monkeypatch):
    """When Colab Secrets ARE available but a secret is empty/missing, the
    function still raises step="credential" naming the missing secret (Req 1.3)."""
    import sys
    import types

    # Build a fake ``google.colab`` module whose ``userdata.get`` returns a
    # username but an EMPTY key -> credential considered missing.
    def fake_get(name):
        return "someuser" if name == "KAGGLE_USERNAME" else ""

    userdata_mod = types.SimpleNamespace(get=fake_get)
    colab_pkg = types.ModuleType("google.colab")
    colab_pkg.userdata = userdata_mod
    google_pkg = types.ModuleType("google")
    google_pkg.colab = colab_pkg

    monkeypatch.setitem(sys.modules, "google", google_pkg)
    monkeypatch.setitem(sys.modules, "google.colab", colab_pkg)

    with pytest.raises(DataAcquisitionError) as excinfo:
        read_kaggle_credential()
    err = excinfo.value
    assert err.step == "credential"
    assert "KAGGLE_KEY" in str(err)  # names the specific missing secret


# =============================================================================
# Req 1.5 / 1.7 — download_dataset failure leaves Download_Directory unchanged
# =============================================================================


class _FailingApi:
    """Fake Kaggle API whose download always raises (network/API failure)."""

    def dataset_download_files(self, *args, **kwargs):
        raise RuntimeError("simulated Kaggle download failure")


class _WritingApi:
    """Fake Kaggle API that 'downloads' by writing files into the given path."""

    def dataset_download_files(self, dataset_slug, path, unzip=True, **kwargs):
        from pathlib import Path

        base = Path(path)
        (base / "cattle_dataset" / "healthy").mkdir(parents=True, exist_ok=True)
        (base / "cattle_dataset" / "lumpy_skin_disease").mkdir(
            parents=True, exist_ok=True
        )
        _write_tiny_png(base / "cattle_dataset" / "healthy" / "cow1.png")
        (base / "metadata.txt").write_text("ok", encoding="utf-8")


def test_download_failure_leaves_download_dir_unchanged(tmp_path):
    """A failed download raises step="download", does not touch a pre-existing
    Download_Directory, and leaves no temp dirs behind (Req 1.5, 1.7)."""
    download_dir = tmp_path / "download"
    download_dir.mkdir()
    sentinel = download_dir / "sentinel.txt"
    sentinel.write_text("pre-existing", encoding="utf-8")

    before = sorted(p.name for p in download_dir.iterdir())

    with pytest.raises(DataAcquisitionError) as excinfo:
        download_dataset(_FailingApi(), "owner/dataset", str(download_dir))
    assert excinfo.value.step == "download"

    # Download_Directory is byte-for-byte unchanged by the failed step.
    after = sorted(p.name for p in download_dir.iterdir())
    assert after == before == ["sentinel.txt"]
    assert sentinel.read_text(encoding="utf-8") == "pre-existing"

    # No leftover temp dirs (``.dl_tmp_*``) in the parent of download_dir.
    leftovers = [p.name for p in tmp_path.iterdir() if p.name.startswith(".dl_tmp_")]
    assert leftovers == [], f"temp dirs leaked: {leftovers}"


def test_download_success_promotes_files_into_download_dir(tmp_path):
    """A successful download promotes temp files into Download_Directory and
    cleans up all temp dirs (Req 1.5)."""
    download_dir = tmp_path / "download"

    returned = download_dataset(_WritingApi(), "owner/dataset", str(download_dir))

    assert str(returned) == str(download_dir)
    assert download_dir.is_dir()
    # Promoted contents are present.
    assert (download_dir / "metadata.txt").read_text(encoding="utf-8") == "ok"
    assert (download_dir / "cattle_dataset" / "healthy" / "cow1.png").is_file()
    # No leftover temp dirs.
    leftovers = [p.name for p in tmp_path.iterdir() if p.name.startswith(".dl_tmp_")]
    assert leftovers == [], f"temp dirs leaked: {leftovers}"


# =============================================================================
# Req 1.6 / 1.7 — verify_dataset step="verification" vs discovered data root
# =============================================================================


def test_verify_raises_on_missing_directory(tmp_path):
    """A non-existent Download_Directory raises step="verification" (Req 1.6)."""
    missing = tmp_path / "does_not_exist"
    with pytest.raises(DataAcquisitionError) as excinfo:
        verify_dataset(str(missing))
    assert excinfo.value.step == "verification"


def test_verify_raises_on_empty_directory(tmp_path):
    """An empty Download_Directory raises step="verification" (Req 1.6)."""
    empty = tmp_path / "download"
    empty.mkdir()
    with pytest.raises(DataAcquisitionError) as excinfo:
        verify_dataset(str(empty))
    assert excinfo.value.step == "verification"


def test_verify_raises_on_missing_class_structure(tmp_path):
    """A non-empty dir lacking the expected class-folder structure raises
    step="verification" (Req 1.6)."""
    download_dir = tmp_path / "download"
    (download_dir / "random_folder").mkdir(parents=True)
    _write_tiny_png(download_dir / "random_folder" / "img.png")
    with pytest.raises(DataAcquisitionError) as excinfo:
        verify_dataset(str(download_dir))
    assert excinfo.value.step == "verification"


def test_verify_returns_data_root_for_healthy_tree(tmp_path):
    """A dir containing a healthy+lumpy structure with an image passes
    verification and returns the discovered data root (Req 1.6)."""
    download_dir = tmp_path / "download"
    download_dir.mkdir()
    expected_root = _build_healthy_tree(download_dir)

    data_root = verify_dataset(str(download_dir))
    assert os.path.normpath(str(data_root)) == os.path.normpath(str(expected_root))
    # Read-only: verification left the tree in place.
    assert (expected_root / "healthy" / "cow1.png").is_file()
