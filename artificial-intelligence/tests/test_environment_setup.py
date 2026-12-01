# =====================================================================
# Unit tests — Section 1: Environment & Dependencies (Task 2.4)
# =====================================================================
# Deliverable adalah SATU notebook (`training_pipeline.ipynb`), jadi test ini
# meng-exec sel-sel Section 1 notebook ke dalam sebuah namespace lalu menguji
# fungsi-fungsi murni-nya secara langsung di CPU.
#
# Yang divalidasi (lihat design.md "Testing Strategy" + requirements.md):
#   - Kegagalan dependency MENYEBUT library yang hilang .................. Req 1.2
#   - `set_seed` reproducible + meng-set flag determinisme .......... Req 1.8, 1.9
#   - `detect_device` mengembalikan cpu saat CUDA tidak ada ............. Req 1.10
#   - `ensure_artifact_dir` idempoten ................................... Req 1.12
#
# Harness mandiri (self-contained loader) di sini sengaja minimal; harness
# resmi/companion diformalkan di task 15.1. Loader hanya meng-exec top-level
# import / class / def dan assignment konstan sederhana, sehingga sel "wiring"
# (yang memanggil ensure_dependencies/set_seed/detect_device dan membaca CONFIG)
# TIDAK ikut dieksekusi dan tidak menuntut torch terpasang saat import modul.
from __future__ import annotations

import ast
import json
import os
import sys
from pathlib import Path

import pytest

# --- Lokasi notebook: artifical-intelligence/training_pipeline.ipynb ---------
_TESTS_DIR = Path(__file__).resolve().parent
_AI_DIR = _TESTS_DIR.parent
NOTEBOOK_PATH = _AI_DIR / "training_pipeline.ipynb"


def load_notebook_namespace(section_filter: str) -> dict:
    """Exec sel-sel kode notebook yang cocok `section_filter` ke namespace baru.

    Hanya node top-level yang "aman untuk definisi" yang dipertahankan:
    ``import`` / ``from import``, ``class``, ``def`` (termasuk async), dan
    assignment ke konstanta literal (mis. dict/list override). Statement
    top-level lain (pemanggilan fungsi wiring, ``DEVICE = detect_device()``,
    ``print(...)``) di-DROP agar tidak ada efek-samping dan tidak menuntut
    torch/CONFIG saat memuat harness.

    Parameter
    ---------
    section_filter : str
        Substring yang harus muncul di sumber sel agar sel ikut dimuat
        (mis. ``"Section 1"``).
    """
    nb = json.loads(NOTEBOOK_PATH.read_text(encoding="utf-8"))
    namespace: dict = {"__name__": "notebook_section"}
    found_any = False

    for cell in nb.get("cells", []):
        if cell.get("cell_type") != "code":
            continue
        source = "".join(cell.get("source", []))
        if section_filter not in source:
            continue
        found_any = True
        kept = _definitions_only(source)
        if kept.strip():
            exec(compile(kept, str(NOTEBOOK_PATH), "exec"), namespace)

    if not found_any:
        raise AssertionError(
            f"Tidak ada sel kode yang cocok filter {section_filter!r} di {NOTEBOOK_PATH}"
        )
    return namespace


def _definitions_only(source: str) -> str:
    """Kembalikan sumber yang hanya berisi definisi top-level yang aman.

    Mempertahankan import, class, fungsi, dan assignment ke literal konstan.
    Membuang pemanggilan/efek-samping top-level sehingga sel wiring tak jalan.
    """
    try:
        tree = ast.parse(source)
    except SyntaxError:  # pragma: no cover - sel tak valid tak terduga
        return ""

    def_types = (
        ast.FunctionDef,
        ast.AsyncFunctionDef,
        ast.ClassDef,
    )
    import_types = (ast.Import, ast.ImportFrom)
    kept_segments: list[str] = []
    for node in tree.body:
        segment = ast.get_source_segment(source, node)
        if segment is None:
            continue
        if isinstance(node, import_types):
            # Import top-level dibungkus try/except agar modul yang BELUM
            # terpasang (mis. torch bila CPU-only tanpa torch) tidak
            # menggagalkan pemuatan seluruh namespace. Fungsi yang butuh
            # modul tsb baru gagal saat DIPANGGIL — dan test terkait
            # sudah dijaga `pytest.importorskip`.
            kept_segments.append(_wrap_import_optional(segment))
        elif isinstance(node, def_types):
            kept_segments.append(segment)
        elif isinstance(node, ast.Assign) and _is_constant_assign(node):
            kept_segments.append(segment)
        # selain itu: top-level call / print / wiring -> di-drop
    return "\n\n".join(seg for seg in kept_segments if seg)


def _wrap_import_optional(import_source: str) -> str:
    """Bungkus statement import agar ImportError diabaikan saat memuat harness."""
    indented = "\n".join("    " + line for line in import_source.splitlines())
    return "try:\n" + indented + "\nexcept ImportError:\n    pass"


def _is_constant_assign(node: ast.Assign) -> bool:
    """True bila RHS assignment adalah literal konstan (aman di-exec)."""
    value = node.value
    return isinstance(
        value,
        (ast.Constant, ast.Dict, ast.List, ast.Tuple, ast.Set),
    )


# Namespace Section 1 dimuat sekali untuk semua test.
_SECTION1 = load_notebook_namespace("Section 1")


# =====================================================================
# EnvironmentSetupError + ensure_dependencies  (Req 1.2)
# =====================================================================
def test_environment_setup_error_names_library_and_step():
    """EnvironmentSetupError menyimpan + menyebut nama library & langkah."""
    EnvironmentSetupError = _SECTION1["EnvironmentSetupError"]
    err = EnvironmentSetupError("timm", step="import")
    assert err.library_name == "timm"
    assert err.step == "import"
    # Pesan error HARUS menamai library spesifik yang gagal (Req 1.2).
    assert "timm" in str(err)
    assert "import" in str(err)


def test_environment_setup_error_rejects_bad_step():
    """Hanya langkah 'import'/'install' yang valid."""
    EnvironmentSetupError = _SECTION1["EnvironmentSetupError"]
    with pytest.raises(ValueError):
        EnvironmentSetupError("timm", step="frobnicate")


def test_ensure_dependencies_reports_missing_library_name(monkeypatch):
    """Library yang hilang & gagal dipasang => error menyebut library itu (Req 1.2).

    `import_module` dibuat selalu gagal untuk nama target, dan proses pip-install
    dibuat gagal, sehingga ensure_dependencies HARUS mengangkat
    EnvironmentSetupError yang menamai library spesifik tsb.
    """
    ensure_dependencies = _SECTION1["ensure_dependencies"]
    EnvironmentSetupError = _SECTION1["EnvironmentSetupError"]

    missing = "totally_missing_lib_xyz"

    def fake_import(name, *args, **kwargs):
        if name == missing:
            raise ImportError(f"No module named {name!r}")
        raise AssertionError(f"import tak terduga: {name}")

    def fake_install(package):
        raise RuntimeError("pip gagal (disimulasikan)")

    monkeypatch.setitem(_SECTION1, "importlib", _SECTION1["importlib"])
    monkeypatch.setattr(_SECTION1["importlib"], "import_module", fake_import)
    monkeypatch.setitem(_SECTION1, "_pip_install", fake_install)

    with pytest.raises(EnvironmentSetupError) as excinfo:
        ensure_dependencies([missing])

    err = excinfo.value
    assert err.library_name == missing  # menamai library yang gagal
    assert err.step == "install"
    assert missing in str(err)


def test_ensure_dependencies_import_failure_after_install(monkeypatch):
    """Install sukses tapi import tetap gagal => step='import' + nama library."""
    ensure_dependencies = _SECTION1["ensure_dependencies"]
    EnvironmentSetupError = _SECTION1["EnvironmentSetupError"]

    missing = "ghost_pkg_abc"

    def always_fail_import(name, *args, **kwargs):
        raise ImportError(f"No module named {name!r}")

    def ok_install(package):
        return None  # pura-pura berhasil

    monkeypatch.setattr(_SECTION1["importlib"], "import_module", always_fail_import)
    monkeypatch.setattr(_SECTION1["importlib"], "invalidate_caches", lambda: None)
    monkeypatch.setitem(_SECTION1, "_pip_install", ok_install)

    with pytest.raises(EnvironmentSetupError) as excinfo:
        ensure_dependencies([missing])

    assert excinfo.value.library_name == missing
    assert excinfo.value.step == "import"


def test_ensure_dependencies_passes_when_all_importable(monkeypatch):
    """Semua library sudah ada => tidak ada install, tidak ada error."""
    ensure_dependencies = _SECTION1["ensure_dependencies"]

    imported: list[str] = []

    def fake_import(name, *args, **kwargs):
        imported.append(name)
        return object()

    def must_not_install(package):  # pragma: no cover - tidak boleh terpanggil
        raise AssertionError("install tidak boleh dipanggil untuk library yang ada")

    monkeypatch.setattr(_SECTION1["importlib"], "import_module", fake_import)
    monkeypatch.setitem(_SECTION1, "_pip_install", must_not_install)

    ensure_dependencies(["aaa", "bbb"])
    assert imported == ["aaa", "bbb"]


# =====================================================================
# set_seed — reproducibility + determinism flags  (Req 1.8, 1.9)
# =====================================================================
def test_set_seed_is_reproducible_and_sets_determinism_flags():
    """Dua `set_seed(seed)` yang sama => urutan RNG identik + flag deterministik.

    Menggunakan RNG `random`/`numpy`/`torch` sebagaimana diseed oleh fungsi,
    lalu memverifikasi flag determinisme PyTorch & cuDNN (Req 1.8, 1.9).
    """
    torch = pytest.importorskip("torch")  # skip rapi bila torch tak terpasang
    import random

    import numpy as np

    set_seed = _SECTION1["set_seed"]

    set_seed(42)
    seq1 = (
        random.random(),
        np.random.rand(),
        torch.randn(3).tolist(),
    )
    # PYTHONHASHSEED di-set ke seed (Req 1.8).
    assert os.environ.get("PYTHONHASHSEED") == "42"
    # Flag determinisme aktif (Req 1.9).
    assert torch.backends.cudnn.deterministic is True
    assert torch.backends.cudnn.benchmark is False

    set_seed(42)
    seq2 = (
        random.random(),
        np.random.rand(),
        torch.randn(3).tolist(),
    )
    assert seq1 == seq2  # reproducible lintas-run dengan seed sama


def test_set_seed_different_seeds_differ():
    """Seed berbeda umumnya menghasilkan urutan RNG berbeda."""
    torch = pytest.importorskip("torch")
    import random

    set_seed = _SECTION1["set_seed"]

    set_seed(42)
    a = (random.random(), torch.randn(2).tolist())
    set_seed(7)
    b = (random.random(), torch.randn(2).tolist())
    assert a != b


# =====================================================================
# detect_device — cpu when no CUDA  (Req 1.10)
# =====================================================================
def test_detect_device_returns_cpu_without_cuda(monkeypatch):
    """Tanpa CUDA, detect_device() mengembalikan device cpu (Req 1.10)."""
    torch = pytest.importorskip("torch")
    detect_device = _SECTION1["detect_device"]

    monkeypatch.setattr(torch.cuda, "is_available", lambda: False)
    dev = detect_device()
    assert isinstance(dev, torch.device)
    assert dev.type == "cpu"


def test_detect_device_returns_cuda_when_available(monkeypatch):
    """Saat CUDA tersedia, detect_device() memilih cuda (Req 1.10)."""
    torch = pytest.importorskip("torch")
    detect_device = _SECTION1["detect_device"]

    monkeypatch.setattr(torch.cuda, "is_available", lambda: True)
    dev = detect_device()
    assert dev.type == "cuda"


# =====================================================================
# ensure_artifact_dir — idempotent creation  (Req 1.12)
# =====================================================================
def test_ensure_artifact_dir_creates_directory(tmp_path):
    """Direktori yang belum ada akan dibuat (Req 1.12)."""
    ensure_artifact_dir = _SECTION1["ensure_artifact_dir"]
    target = tmp_path / "artifacts" / "run1"
    assert not target.exists()
    returned = ensure_artifact_dir(target)
    assert target.exists() and target.is_dir()
    assert Path(returned) == target  # mengembalikan Path ke direktori


def test_ensure_artifact_dir_is_idempotent(tmp_path):
    """Pemanggilan berulang pada direktori yang sama tidak error (Req 1.12)."""
    ensure_artifact_dir = _SECTION1["ensure_artifact_dir"]
    target = tmp_path / "artifacts"

    first = ensure_artifact_dir(target)
    # tulis sebuah berkas untuk memastikan isi direktori tidak dihapus.
    marker = target / "keep.txt"
    marker.write_text("x", encoding="utf-8")

    second = ensure_artifact_dir(target)  # harus idempoten, tanpa error
    assert Path(first) == Path(second) == target
    assert target.is_dir()
    assert marker.exists()  # isi lama tetap ada (bukan rekreasi destruktif)


def test_ensure_artifact_dir_accepts_str_path(tmp_path):
    """Menerima path berupa str, bukan hanya Path."""
    ensure_artifact_dir = _SECTION1["ensure_artifact_dir"]
    target = tmp_path / "as_string"
    returned = ensure_artifact_dir(str(target))
    assert target.is_dir()
    assert Path(returned) == target
