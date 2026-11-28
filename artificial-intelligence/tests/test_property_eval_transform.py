# Feature: ai-model-training-pipeline, Property 7
"""Property-based test for the eval transform's fixed shape and determinism.

Property 7: Eval transform produces a fixed-shape, deterministic tensor.
    For any input image, the evaluation transform yields a tensor of shape
    ``(3, 224, 224)``, and applying the eval transform to the same image twice
    yields identical tensors (deterministic resize + normalize, used by
    val/test loaders and by TTA-disabled prediction).

Validates: Requirements 2.10, 2.12, 8.3
Refer to design.md -> "Correctness Properties" -> Property 7.

Design / implementation note
----------------------------
The transform under test is produced by the notebook's OWN ``build_transforms``
(Section 3, part C of ``training_pipeline.ipynb``, code cell id ``sec3-part-c``).
``build_transforms(img_size, mean, std)`` returns ``(train_tf, eval_tf)`` where
``eval_tf`` is a deterministic ``Resize((img_size, img_size)) -> ToTensor ->
Normalize(mean, std)`` pipeline with NO random augmentation. Resizing straight
to ``(img_size, img_size)`` guarantees the output is always
``(3, img_size, img_size)`` and byte-for-byte identical for the same image.

``build_transforms`` is a *pure* function (reads no Colab globals), so we load
it by parsing the notebook JSON and exec-ing exactly the ``sec3-part-c`` cell
into a dedicated namespace. The notebook file itself is NOT modified by this
test (other tasks edit it concurrently).

The ``sec3-part-c`` cell imports ``torch``, ``torchvision``, and ``PIL`` at the
top, so those must be importable before the cell can be exec'd. We guard with
``pytest.importorskip`` so this test SKIPS gracefully (rather than erroring) on
an environment -- such as the dedicated ``artificial-intelligence/.venv`` -- that
does not ship torch/torchvision.
"""

import json
import os

import pytest

# The eval-transform cell imports these heavy ML libraries at module top; they
# target the Colab runtime and may be absent locally. Skip gracefully when not
# installed (importing them also makes them available to the exec'd cell).
torch = pytest.importorskip("torch")
pytest.importorskip("torchvision")

from hypothesis import HealthCheck, given, settings  # noqa: E402
from hypothesis import strategies as st  # noqa: E402
from PIL import Image  # noqa: E402

# --- Locate and load the notebook's own build_transforms ---------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_TRANSFORMS_CELL_ID = "sec3-part-c"

# The fixed network input side (Req 2.10): eval output must be (3, 224, 224).
_IMG_SIZE = 224
# Standard ImageNet per-channel normalization stats are a valid, concrete
# (mean, std); the property is about shape + determinism, not the stat values.
_MEAN = (0.485, 0.456, 0.406)
_STD = (0.229, 0.224, 0.225)


def _load_notebook_cells(notebook_path):
    with open(notebook_path, "r", encoding="utf-8") as fh:
        return json.load(fh).get("cells", [])


def _find_code_cell_by_id(cells, cell_id):
    for cell in cells:
        if cell.get("id") == cell_id and cell.get("cell_type") == "code":
            return "".join(cell.get("source", []))
    return None


def _load_transforms_namespace(notebook_path):
    """Exec the Section 3 part-C cell and return its namespace.

    Fails loudly (AssertionError) if the cell cannot be located, so a
    moved/renamed cell surfaces immediately instead of silently testing
    nothing.
    """
    cells = _load_notebook_cells(notebook_path)
    namespace = {"__name__": "nb_eval_transform"}
    src = _find_code_cell_by_id(cells, _TRANSFORMS_CELL_ID)
    assert src is not None, (
        f"Could not find code cell id={_TRANSFORMS_CELL_ID!r} "
        f"(defining build_transforms) in {notebook_path!r}"
    )
    exec(compile(src, f"<{_TRANSFORMS_CELL_ID}>", "exec"), namespace)

    assert "build_transforms" in namespace, (
        "build_transforms was not defined by sec3-part-c"
    )
    return namespace


_NS = _load_transforms_namespace(_NOTEBOOK_PATH)
build_transforms = _NS["build_transforms"]

# The eval transform is a pure, stateless pipeline, so build it once and reuse
# it across all Hypothesis examples.
_, _EVAL_TF = build_transforms(_IMG_SIZE, _MEAN, _STD)


# --- Image generation --------------------------------------------------------


@st.composite
def _rgb_image(draw):
    """Draw a synthetic RGB ``PIL.Image`` of varying (W, H), including non-square.

    Sizes are kept small but intentionally cover non-square and both tiny and
    larger-than-target dimensions so the deterministic resize is exercised in
    the up-, down-, and mixed-scaling directions.
    """
    w = draw(st.integers(min_value=1, max_value=320))
    h = draw(st.integers(min_value=1, max_value=320))
    r = draw(st.integers(min_value=0, max_value=255))
    g = draw(st.integers(min_value=0, max_value=255))
    b = draw(st.integers(min_value=0, max_value=255))
    return Image.new("RGB", (w, h), (r, g, b))


# --- The property ------------------------------------------------------------


@settings(
    max_examples=100,
    deadline=None,  # resizing larger images on CPU can be slow; don't time out
    suppress_health_check=[HealthCheck.data_too_large],
)
@given(image=_rgb_image())
def test_eval_transform_fixed_shape_and_deterministic(image):
    """Eval transform -> (3, 224, 224) and is deterministic per image (Property 7)."""
    first = _EVAL_TF(image)
    second = _EVAL_TF(image)

    # (a) Fixed shape: always (3, img_size, img_size) regardless of input size.
    assert tuple(first.shape) == (3, _IMG_SIZE, _IMG_SIZE), (
        f"expected shape (3, {_IMG_SIZE}, {_IMG_SIZE}), got {tuple(first.shape)} "
        f"for input image size {image.size}"
    )
    assert tuple(second.shape) == (3, _IMG_SIZE, _IMG_SIZE)

    # (b) Determinism: applying the eval transform twice to the SAME image
    # yields byte-for-byte identical tensors (no random augmentation).
    assert torch.equal(first, second), (
        "eval transform was not deterministic: two applications to the same "
        f"image (size {image.size}) produced differing tensors"
    )
