# Feature: ai-model-training-pipeline, Property 20
"""Property-based test for reproducible dataloader worker ordering.

Property 20: Reproducible dataloader worker ordering.
    With the seeded ``torch.Generator`` and ``worker_init_fn``, two passes over
    the train ``DataLoader`` (after reseeding) produce the same batch/sample
    ordering and the same worker augmentation ordering. Iterating the loader
    twice (same seed and worker configuration) yields identical sample ordering
    AND identical augmented tensors, so augmentation ordering is reproducible
    across runs.

Validates: Requirements 11.2
Refer to design.md -> "Correctness Properties" -> Property 20.

Design / implementation note
----------------------------
The functions under test are the notebook's OWN ``build_transforms``,
``CattleDataset``, ``seed_worker``, and ``build_dataloaders`` (Section 3, part C
of ``training_pipeline.ipynb``, code cell id ``sec3-part-c``) together with the
seeding helper ``set_seed`` (Section 1).

``build_dataloaders`` constructs a fresh seeded ``torch.Generator``
(``manual_seed(cfg["seed"])``) that drives the TRAIN loader's shuffle/sampler,
and wires ``worker_init_fn=seed_worker`` so each worker reseeds ``numpy`` and
``random`` deterministically from ``torch.initial_seed()``. Consequently the
sequence of samples drawn (ordering) and the random augmentation applied to each
(crop/flip/rotation/jitter ordering) are a deterministic function of the seed +
worker configuration. Reseeding the global RNG with ``set_seed`` and rebuilding
the loader must reproduce an identical pass: identical sample ordering AND
byte-for-byte identical augmented tensors.

These symbols are *pure* (they read no Colab globals), so we load them by
parsing the notebook JSON and exec-ing exactly the needed cells into dedicated
namespaces -- mirroring the loader pattern in ``test_property_eval_transform.py``
and ``test_property_train_only_norm.py``. ``set_seed`` lives in a Section 1 cell
that carries no ``id``, so it is located by matching ``def set_seed`` in the cell
source rather than by cell id. The notebook file itself is NOT modified by this
test (other tasks edit it concurrently).

The ``sec3-part-c`` and Section 1 cells import ``torch``/``torchvision``/``PIL``
at module top, so those must be importable before the cells can be exec'd. We
guard with ``pytest.importorskip`` so this test SKIPS gracefully (rather than
erroring) on an environment -- such as the dedicated
``artificial-intelligence/.venv`` -- that does not ship torch/torchvision.

DataLoaders are expensive to construct and iterate repeatedly, so this property
runs with a reduced ``max_examples`` and keeps ``num_workers`` small and
CPU-only.
"""

import json
import os

import pytest

# The notebook cells import these heavy ML libraries at module top; they target
# the Colab runtime and may be absent locally. Skip gracefully when not
# installed (importing them also makes them available to the exec'd cells).
torch = pytest.importorskip("torch")
pytest.importorskip("torchvision")

from hypothesis import HealthCheck, given, settings  # noqa: E402
from hypothesis import strategies as st  # noqa: E402
from PIL import Image  # noqa: E402

# --- Locate and load the notebook's own dataloader-building symbols ----------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_LOADERS_CELL_ID = "sec3-part-c"

# Fixed network input side; a small img_size keeps augmentation cheap while
# still exercising the full random train pipeline.
_IMG_SIZE = 32
# ImageNet-ish per-channel normalization stats; any concrete (mean, std) is fine
# since the property concerns reproducibility, not the stat values.
_MEAN = (0.485, 0.456, 0.406)
_STD = (0.229, 0.224, 0.225)
# The four cattle disease classes used throughout the pipeline.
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


def _find_code_cell_containing(cells, needle):
    """Return the source of the first code cell whose text contains ``needle``.

    Used for ``set_seed``, which lives in a Section 1 cell that carries no
    stable ``id``; matching on the function definition locates it robustly.
    """
    for cell in cells:
        if cell.get("cell_type") != "code":
            continue
        src = "".join(cell.get("source", []))
        if needle in src:
            return src
    return None


def _load_set_seed(cells):
    """Exec the Section 1 cell defining ``set_seed`` and return the function.

    That cell's body is only ``import`` statements + the ``set_seed`` definition
    (it reads no Colab globals), so it exec's cleanly in isolation.
    """
    src = _find_code_cell_containing(cells, "def set_seed")
    assert src is not None, (
        f"Could not find a code cell defining set_seed in {_NOTEBOOK_PATH!r}"
    )
    namespace = {"__name__": "nb_set_seed"}
    exec(compile(src, "<set_seed>", "exec"), namespace)
    assert "set_seed" in namespace, "set_seed was not defined by the Section 1 cell"
    return namespace["set_seed"]


def _load_loaders_namespace(cells):
    """Exec the Section 3 part-C cell and return its namespace.

    Fails loudly (AssertionError) if the cell cannot be located, so a
    moved/renamed cell surfaces immediately instead of silently testing
    nothing.
    """
    src = _find_code_cell_by_id(cells, _LOADERS_CELL_ID)
    assert src is not None, (
        f"Could not find code cell id={_LOADERS_CELL_ID!r} "
        f"(defining build_dataloaders) in {_NOTEBOOK_PATH!r}"
    )
    namespace = {"__name__": "nb_worker_ordering"}
    exec(compile(src, f"<{_LOADERS_CELL_ID}>", "exec"), namespace)
    for sym in ("build_transforms", "CattleDataset", "seed_worker", "build_dataloaders"):
        assert sym in namespace, f"{sym} was not defined by {_LOADERS_CELL_ID}"
    return namespace


_CELLS = _load_notebook_cells(_NOTEBOOK_PATH)
set_seed = _load_set_seed(_CELLS)
_NS = _load_loaders_namespace(_CELLS)
build_dataloaders = _NS["build_dataloaders"]


# --- Synthetic dataset generation --------------------------------------------
#
# A tiny labeled dataset is materialized on a temp dir: a handful of distinct
# RGB images per class. Each image is given visibly different content so the
# random train augmentations (crop/flip/rotation/jitter) have real signal to
# reorder; reproducibility must hold regardless of the exact pixels.


def _write_distinct_image(path, idx):
    """Write a small RGB PNG whose content varies with ``idx``.

    A simple deterministic gradient keyed on ``idx`` gives each sample distinct
    pixels so augmentation is non-trivial and sample identity is meaningful.
    """
    base_r = (idx * 37) % 256
    base_g = (idx * 59) % 256
    base_b = (idx * 83) % 256
    img = Image.new("RGB", (40, 48), (base_r, base_g, base_b))
    # Add a differently colored quadrant so flips/rotations actually change the
    # tensor (a flat image would be augmentation-invariant).
    quad = Image.new("RGB", (20, 24), ((base_r + 128) % 256, base_g, (base_b + 64) % 256))
    img.paste(quad, (0, 0))
    img.save(path, format="PNG")


@st.composite
def _dataset_df(draw, tmp_dir):
    """Draw a split DataFrame-like dict of columns on disk under ``tmp_dir``.

    Returns a lightweight object exposing the ``path``/``label_idx``/``split``
    columns ``build_dataloaders`` reads. The TRAIN split gets several samples
    per class (so ordering has something to permute); val/test are kept minimal.
    """
    import pandas as pd  # local import: only needed when torch/vision present

    rows = []
    counter = 0
    for label_idx in range(_NUM_CLASSES):
        n_train = draw(st.integers(min_value=2, max_value=4))
        for _ in range(n_train):
            p = os.path.join(tmp_dir, f"img_{counter}.png")
            _write_distinct_image(p, counter)
            rows.append({"path": p, "label_idx": label_idx, "split": "train"})
            counter += 1
    return pd.DataFrame(rows)


def _cfg(batch_size, num_workers, use_weighted_sampler, seed):
    return {
        "img_size": _IMG_SIZE,
        "batch_size": batch_size,
        "num_workers": num_workers,
        "use_weighted_sampler": use_weighted_sampler,
        "num_classes": _NUM_CLASSES,
        "seed": seed,
        "pin_memory": False,  # CPU-only
    }


def _run_pass(df, cfg):
    """Reseed, build the TRAIN loader, iterate once, and record the pass.

    Returns ``(labels, tensors)`` where ``labels`` is the flat sample-label
    ordering across all batches (capturing batch/sample ordering) and
    ``tensors`` is the matching list of augmented sample tensors (capturing the
    worker augmentation ordering).
    """
    set_seed(cfg["seed"])
    loaders = build_dataloaders(df, cfg, _MEAN, _STD)
    train_loader = loaders["train"]
    assert train_loader is not None, "expected a non-empty TRAIN loader"

    labels = []
    tensors = []
    for batch_imgs, batch_labels in train_loader:
        for i in range(batch_imgs.shape[0]):
            labels.append(int(batch_labels[i].item()))
            tensors.append(batch_imgs[i].clone())
    return labels, tensors


# --- The property ------------------------------------------------------------
#
# max_examples is intentionally small: each example materializes images on disk
# and builds + fully iterates the TRAIN DataLoader twice, which is expensive.
# 25 examples still spans a range of batch sizes, worker counts (0 and small),
# sampler modes, and seeds while keeping the suite fast.


@settings(
    max_examples=25,  # dataloaders are costly to rebuild/iterate; keep it modest
    deadline=None,  # CPU augmentation + process spin-up can be slow
    suppress_health_check=[HealthCheck.function_scoped_fixture, HealthCheck.too_slow],
)
@given(
    data=st.data(),
    batch_size=st.integers(min_value=1, max_value=4),
    num_workers=st.integers(min_value=0, max_value=2),  # CPU-only, small
    use_weighted_sampler=st.booleans(),
    seed=st.integers(min_value=0, max_value=2**31 - 1),
)
def test_train_loader_ordering_reproducible(
    tmp_path_factory, data, batch_size, num_workers, use_weighted_sampler, seed
):
    """Two reseeded passes over the TRAIN loader match in ordering AND
    augmented tensors (Property 20)."""
    tmp_dir = tmp_path_factory.mktemp("worker_ordering")
    df = data.draw(_dataset_df(str(tmp_dir)))

    cfg = _cfg(batch_size, num_workers, use_weighted_sampler, seed)

    first_labels, first_tensors = _run_pass(df, cfg)
    second_labels, second_tensors = _run_pass(df, cfg)

    # (a) Batch/sample ordering: identical label sequence across the two passes.
    assert first_labels == second_labels, (
        "TRAIN loader sample ordering differed across two reseeded passes "
        f"(seed={seed}, batch_size={batch_size}, num_workers={num_workers}, "
        f"weighted={use_weighted_sampler}): {first_labels} != {second_labels}"
    )

    # Guard against a vacuous pass: the loader must actually yield samples. A
    # plain-shuffle loader visits every row exactly once; a WeightedRandomSampler
    # draws with replacement (num_samples == dataset size) so it also yields a
    # positive count, but not necessarily each distinct row.
    if use_weighted_sampler:
        assert len(first_tensors) > 0
    else:
        assert len(first_tensors) == len(df)

    # (b) Worker augmentation ordering: each sample's augmented tensor matches
    # byte-for-byte across the two passes.
    assert len(first_tensors) == len(second_tensors)
    for pos, (a, b) in enumerate(zip(first_tensors, second_tensors)):
        assert torch.equal(a, b), (
            "augmented tensor at ordering position "
            f"{pos} differed across two reseeded passes "
            f"(seed={seed}, batch_size={batch_size}, num_workers={num_workers}, "
            f"weighted={use_weighted_sampler})"
        )
