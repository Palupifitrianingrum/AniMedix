# Feature: ai-model-training-pipeline — companion test harness (Task 15.1)
"""Shared harness for importing the training-notebook's own functions into tests.

The deliverable for this feature is a single Colab notebook
(``artificial-intelligence/training_pipeline.ipynb``). Its pure-logic functions
are intentionally kept free of Colab-only globals so the test section can
exec them on CPU with synthetic inputs (see design.md -> "Testing Strategy").

Historically each test file independently parsed the notebook JSON and
exec-ed specific cells (by ``id`` or by a source *marker*) to load the one or
two functions it needed, sometimes injecting a minimal ``torch`` stub so a
torch-free function could still be defined when real torch is absent (as on the
dedicated ``artificial-intelligence/.venv``). This module formalizes that
pattern into a single reusable harness so every property/unit test — and the
Task 15.2 mini-pipeline smoke test — loads the notebook's functions uniformly.

Design intent
-------------
* Dependency-light: only the stdlib (``json``, ``os``, ``ast``, ``sys``,
  ``types``). Importable without ``torch`` / ``timm`` / ``numpy``.
* Never mutates the notebook file. Cells are read and exec-ed; the ``.ipynb``
  is treated as read-only (other tasks edit it concurrently).
* Honors the stable cell ids and content markers the existing tests already
  rely on, exposed through a friendly ``SECTION_SELECTORS`` map.

Public API
----------
``load_notebook(path=None)``
    Parse the notebook JSON into a dict (defaults to the sibling
    ``../training_pipeline.ipynb``).
``cell_source_by_id(nb, cell_id)`` / ``cell_source_by_marker(nb, marker)``
    Locate a single code cell's source by notebook id or by a substring that
    appears in its source.
``exec_cells(cell_selectors, namespace=None, torch_stub=False)``
    Exec an ordered list of cells (selected by id or marker) into one shared
    namespace and return it; optionally inject a minimal ``torch`` stub.
``load_pipeline_namespace(sections=None, torch_stub=False)``
    Convenience wrapper that always execs the Config Block (Section 0) first,
    then the requested friendly section keys in order, so callers get
    ``CONFIG`` / ``CLASSES`` / ``label2idx`` plus the requested functions in a
    single namespace.
"""

import ast
import json
import os
import sys
import types

__all__ = [
    "DEFAULT_NOTEBOOK_PATH",
    "SECTION_SELECTORS",
    "CellSelector",
    "load_notebook",
    "cell_source_by_id",
    "cell_source_by_marker",
    "exec_cells",
    "load_pipeline_namespace",
    "make_torch_stub",
]

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)


# ---------------------------------------------------------------------------
# Cell selectors
# ---------------------------------------------------------------------------
#
# A "selector" identifies one code cell either by its notebook ``id`` or by a
# content ``marker`` (a substring guaranteed to appear in that cell's source
# and nowhere earlier). Several Section-0/7/8/9 cells have no notebook id, so
# marker lookup is required for them; the data/preprocessing/trainer cells all
# carry stable ids. This mirrors exactly what the existing per-test loaders do.


class CellSelector:
    """A single-cell selector resolvable by notebook id or source marker.

    Construct via :meth:`by_id` or :meth:`by_marker`. Normalized tuples
    ``("id", value)`` / ``("marker", value)`` are also accepted directly by the
    exec helpers, so tests can pass raw tuples without importing this class.
    """

    __slots__ = ("kind", "value")

    def __init__(self, kind, value):
        if kind not in ("id", "marker"):
            raise ValueError(f"CellSelector kind must be 'id' or 'marker', got {kind!r}")
        self.kind = kind
        self.value = value

    @classmethod
    def by_id(cls, cell_id):
        return cls("id", cell_id)

    @classmethod
    def by_marker(cls, marker):
        return cls("marker", marker)

    def __repr__(self):
        return f"CellSelector({self.kind!r}, {self.value!r})"


def _coerce_selector(selector):
    """Normalize a user-supplied selector into a :class:`CellSelector`.

    Accepts a :class:`CellSelector`, or a ``(kind, value)`` tuple/list where
    ``kind`` is ``"id"`` or ``"marker"``.
    """
    if isinstance(selector, CellSelector):
        return selector
    if isinstance(selector, (tuple, list)) and len(selector) == 2:
        return CellSelector(selector[0], selector[1])
    raise TypeError(
        "Each cell selector must be a CellSelector or a (kind, value) tuple; "
        f"got {selector!r}"
    )


# Friendly section keys -> the ordered selectors the existing tests use.
# Keys map to a list of selectors so a section can span multiple cells; execed
# in listed order. Section 0 (config + classes) is handled specially by
# ``load_pipeline_namespace`` (always prepended), but is also addressable here.
SECTION_SELECTORS = {
    # Section 0 — Config Block. Neither cell carries a notebook id, so both are
    # located by a stable source marker.
    "section0_config": [CellSelector.by_marker("CONFIG = {")],
    "section0_classes": [CellSelector.by_marker("CLASSES = [")],
    "section0": [
        CellSelector.by_marker("CONFIG = {"),
        CellSelector.by_marker("CLASSES = ["),
    ],
    # Section 1 — Environment & Dependencies. The seeding cell defines set_seed.
    "section1": [CellSelector.by_marker("def set_seed")],
    "section1_seed": [CellSelector.by_marker("def set_seed")],
    # Section 2 — Data Acquisition.
    "section2": [
        CellSelector.by_id("69613f56"),
        CellSelector.by_id("sec2-download-verify"),
    ],
    # Section 3 — Inline Preprocessing (parts A/B/C), all with stable ids.
    "section3_part_a": [CellSelector.by_id("sec3-part-a")],
    "section3_part_a_analyze": [CellSelector.by_id("sec3-part-a-analyze-image")],
    "section3_part_b": [CellSelector.by_id("sec3-part-b")],
    "section3_part_b_splits": [CellSelector.by_id("sec3-part-b2-make-splits")],
    "section3_part_b_stats": [CellSelector.by_id("sec3-part-b3-stats")],
    "section3_part_c": [CellSelector.by_id("sec3-part-c")],
    "section3": [
        CellSelector.by_id("sec3-part-a"),
        CellSelector.by_id("sec3-part-a-analyze-image"),
        CellSelector.by_id("sec3-part-b"),
        CellSelector.by_id("sec3-part-b2-make-splits"),
        CellSelector.by_id("sec3-part-b3-stats"),
        CellSelector.by_id("sec3-part-c"),
    ],
    # Section 4 — Model Builder.
    "section4": [CellSelector.by_id("653daac0")],
    # Section 5 — Loss Builder.
    "section5": [CellSelector.by_id("ea4747f8")],
    # Section 6 — Trainer (two-phase).
    "section6": [
        CellSelector.by_id("sec6-freeze-unfreeze-scheduler"),
        CellSelector.by_id("sec6-earlystop-checkpoint"),
        CellSelector.by_id("sec6-train-loop"),
    ],
    "section6_sched": [CellSelector.by_id("sec6-freeze-unfreeze-scheduler")],
    "section6_checkpoint": [CellSelector.by_id("sec6-earlystop-checkpoint")],
    "section6_train_loop": [CellSelector.by_id("sec6-train-loop")],
    # Section 7 — Evaluator (+ TTA). No notebook id; located by marker.
    "section7": [CellSelector.by_marker("def aggregate_tta")],
    # Section 8 — Grad-CAM. No notebook id; located by marker.
    "section8": [CellSelector.by_marker("def gradcam_overlays")],
    # Section 9 — Artifact Writer. No notebook id; located by marker.
    "section9": [CellSelector.by_marker("def save_artifacts")],
}


# ---------------------------------------------------------------------------
# Notebook loading / cell lookup
# ---------------------------------------------------------------------------


def load_notebook(path=None):
    """Parse and return the notebook JSON as a dict.

    ``path`` defaults to :data:`DEFAULT_NOTEBOOK_PATH` (``../training_pipeline.ipynb``
    relative to this tests directory). The notebook file is only *read*.
    """
    notebook_path = DEFAULT_NOTEBOOK_PATH if path is None else path
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def _iter_code_cells(nb):
    for cell in nb.get("cells", []):
        if cell.get("cell_type") == "code":
            yield cell


def _cell_source(cell):
    """Join a notebook cell's ``source`` (list of lines or a single string)."""
    source = cell.get("source", [])
    if isinstance(source, str):
        return source
    return "".join(source)


def cell_source_by_id(nb, cell_id):
    """Return the source of the code cell with notebook id ``cell_id``.

    Returns ``None`` if no such code cell exists.
    """
    for cell in _iter_code_cells(nb):
        if cell.get("id") == cell_id:
            return _cell_source(cell)
    return None


def cell_source_by_marker(nb, marker):
    """Return the source of the first code cell whose source contains ``marker``.

    Returns ``None`` if no code cell matches.
    """
    for cell in _iter_code_cells(nb):
        source = _cell_source(cell)
        if marker in source:
            return source
    return None


def _resolve_selector_source(nb, selector):
    """Resolve one selector to its cell source, raising a clear error if missing."""
    sel = _coerce_selector(selector)
    if sel.kind == "id":
        src = cell_source_by_id(nb, sel.value)
        if src is None:
            raise AssertionError(
                f"Could not find code cell with id={sel.value!r} in the notebook. "
                "A cell may have been moved or renamed."
            )
        return src
    # marker
    src = cell_source_by_marker(nb, sel.value)
    if src is None:
        raise AssertionError(
            f"Could not find a code cell containing marker {sel.value!r} in the "
            "notebook. A cell may have been moved or renamed."
        )
    return src


# ---------------------------------------------------------------------------
# Minimal torch stub (optional)
# ---------------------------------------------------------------------------


def make_torch_stub():
    """Build a minimal ``torch`` stub for exec-ing torch-decorated cells.

    Several notebook cells import ``torch`` / ``torch.nn.functional`` and apply
    decorators like ``@torch.no_grad()`` *at import time*, even though the pure
    function under test (e.g. ``aggregate_tta``) never touches torch at runtime.
    When real torch is absent, this stub provides just enough surface for those
    cells to exec: a passthrough ``no_grad`` decorator and empty ``torch.nn`` /
    ``torch.nn.functional`` modules.

    Returns ``(modules_dict)`` mapping module name -> module object, suitable
    for temporary insertion into :data:`sys.modules`.
    """

    def no_grad(*_args, **_kwargs):
        # Supports both ``@torch.no_grad`` and ``@torch.no_grad()`` usage.
        if len(_args) == 1 and callable(_args[0]) and not _kwargs:
            return _args[0]

        def decorator(fn):
            return fn

        return decorator

    def enable_grad(*_args, **_kwargs):
        if len(_args) == 1 and callable(_args[0]) and not _kwargs:
            return _args[0]

        def decorator(fn):
            return fn

        return decorator

    torch_stub = types.ModuleType("torch")
    torch_stub.no_grad = no_grad
    torch_stub.enable_grad = enable_grad

    nn_mod = types.ModuleType("torch.nn")
    functional_mod = types.ModuleType("torch.nn.functional")
    nn_mod.functional = functional_mod
    torch_stub.nn = nn_mod

    return {
        "torch": torch_stub,
        "torch.nn": nn_mod,
        "torch.nn.functional": functional_mod,
    }


# ---------------------------------------------------------------------------
# Cell execution
# ---------------------------------------------------------------------------


def exec_cells(cell_selectors, namespace=None, torch_stub=False, nb=None):
    """Exec the selected notebook cells into a shared namespace and return it.

    Parameters
    ----------
    cell_selectors : iterable
        Ordered selectors (``CellSelector`` or ``(kind, value)`` tuples). Cells
        are execed in the given order into the *same* namespace, so later cells
        can reference names defined by earlier ones.
    namespace : dict, optional
        Namespace to populate. A fresh one is created when ``None``. A
        ``__name__`` key is seeded if absent so cells using ``__name__`` behave.
    torch_stub : bool
        When true, a minimal ``torch`` stub (see :func:`make_torch_stub`) is
        injected into ``sys.modules`` only for the duration of the exec and only
        for modules not already present, then removed. Lets torch-free functions
        load when real torch is unavailable.
    nb : dict, optional
        A pre-loaded notebook dict (from :func:`load_notebook`). Loaded from the
        default path when ``None``.

    Returns
    -------
    dict
        The populated namespace.
    """
    if nb is None:
        nb = load_notebook()
    if namespace is None:
        namespace = {}
    namespace.setdefault("__name__", "nb_harness")

    sources = [_resolve_selector_source(nb, sel) for sel in cell_selectors]

    injected = []
    if torch_stub:
        for name, module in make_torch_stub().items():
            if name not in sys.modules:
                sys.modules[name] = module
                injected.append(name)

    try:
        for src, sel in zip(sources, cell_selectors):
            label = _coerce_selector(sel).value
            exec(compile(src, f"<notebook-cell:{label}>", "exec"), namespace)
    finally:
        for name in injected:
            sys.modules.pop(name, None)

    return namespace


def load_pipeline_namespace(sections=None, torch_stub=False, nb=None):
    """Exec the Config Block plus requested sections into one shared namespace.

    The Section 0 Config Block (``CONFIG`` dict + ``CLASSES`` / ``label2idx`` /
    ``idx2label``) is ALWAYS execed first so callers reliably get the single
    source of truth and the canonical label map, then the ``sections`` are
    execed in the order given.

    Parameters
    ----------
    sections : iterable of str, optional
        Friendly section keys from :data:`SECTION_SELECTORS` (e.g.
        ``"section3_part_a"``, ``"section7"``). ``None`` loads only Section 0.
    torch_stub : bool
        Forwarded to :func:`exec_cells`.
    nb : dict, optional
        Pre-loaded notebook; loaded from the default path when ``None``.

    Returns
    -------
    dict
        Namespace containing ``CONFIG``/``CLASSES``/``label2idx``/``idx2label``
        plus whatever the requested section cells define.
    """
    if nb is None:
        nb = load_notebook()

    # Build the ordered selector list: Section 0 first (config then classes),
    # then each requested section's selectors in order.
    selectors = list(SECTION_SELECTORS["section0"])
    requested = [] if sections is None else list(sections)
    for key in requested:
        if key in ("section0", "section0_config", "section0_classes"):
            # Section 0 is already included; skip to avoid double-exec.
            continue
        if key not in SECTION_SELECTORS:
            raise KeyError(
                f"Unknown section key {key!r}. Known keys: "
                f"{sorted(SECTION_SELECTORS)}"
            )
        selectors.extend(SECTION_SELECTORS[key])

    return exec_cells(selectors, torch_stub=torch_stub, nb=nb)
