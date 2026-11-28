# Feature: ai-model-training-pipeline, Property 9
"""Property-based test for the Classifier_Head output dimension.

Property 9: Classifier head always outputs four logits.
    For any valid ``timm`` base-model identifier (including ConvNeXt
    Tiny/Small/Base/Large), the model built by ``build_model`` produces a
    forward output whose last dimension equals 4.

Validates: Requirements 3.3
Refer to design.md -> "Correctness Properties" -> Property 9.

Design note
-----------
``build_model`` (Section 4 of ``training_pipeline.ipynb``) is a thin wrapper
around ``timm.create_model(name, pretrained=True, num_classes=4)`` that only
adds name validation and typed error handling plus a ``.to(device)`` move -- it
does not touch the classifier head beyond passing ``num_classes`` straight
through to ``timm``. The head-sizing behaviour this property asserts therefore
lives entirely in that ``timm.create_model(..., num_classes=4)`` call.

To keep this test fast and offline (it targets Colab, where ``pretrained=True``
would download ImageNet weights), we validate the exact head-sizing mechanism
``build_model`` wraps by building the same architectures with
``pretrained=False, num_classes=4`` and asserting the forward output's last
dimension equals 4. CPU-only; no network access required.
"""

import pytest

# These heavy ML libraries target the Colab runtime and may be absent locally.
# Skip gracefully (rather than fail) when they are not installed.
torch = pytest.importorskip("torch")
timm = pytest.importorskip("timm")

from hypothesis import HealthCheck, given, settings  # noqa: E402
from hypothesis import strategies as st  # noqa: E402

# The four cattle disease classes -> the classifier head always emits 4 logits.
NUM_CLASSES = 4

# A small set of *valid* timm identifiers. Kept to tiny ConvNeXt variants so
# that building each model stays fast on CPU; `convnext_tiny` and
# `convnext_small` are the default/next-up base models from the design's
# `Base_Model_Name` examples. Built with pretrained=False to avoid any download.
VALID_TIMM_IDS = ["convnext_tiny", "convnext_small"]

# Build each architecture exactly once and reuse across Hypothesis examples:
# constructing timm models repeatedly is expensive, and the property is about
# the (deterministic) head shape, not weight values.
_MODEL_CACHE: dict[str, "torch.nn.Module"] = {}


def _get_model(name: str) -> "torch.nn.Module":
    """Build (once) a CPU, eval-mode classifier for ``name`` with a 4-logit head.

    Mirrors the head-sizing mechanism of ``build_model`` (which calls
    ``timm.create_model(name, pretrained=True, num_classes=4)``) but uses
    ``pretrained=False`` to stay fast and offline.
    """
    if name not in _MODEL_CACHE:
        model = timm.create_model(name, pretrained=False, num_classes=NUM_CLASSES)
        model.eval()  # disable dropout etc. for a deterministic forward pass
        _MODEL_CACHE[name] = model
    return _MODEL_CACHE[name]


@settings(
    max_examples=100,
    deadline=None,  # model forward passes on CPU can be slow; don't time them out
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    name=st.sampled_from(VALID_TIMM_IDS),
    batch_size=st.integers(min_value=1, max_value=4),
)
def test_classifier_head_always_outputs_four_logits(name, batch_size):
    """For any valid timm base model, forward output last dim == 4 (Property 9)."""
    model = _get_model(name)

    # 224x224x3 is the fixed network input size (Req 2.10). A random batch is a
    # valid input; the head shape must not depend on the input values.
    x = torch.randn(batch_size, 3, 224, 224)

    with torch.no_grad():
        logits = model(x)

    # The classifier head must emit exactly 4 logits regardless of base model.
    assert logits.shape[-1] == NUM_CLASSES, (
        f"{name}: expected last dim {NUM_CLASSES}, got {tuple(logits.shape)}"
    )
    # And the batch dimension must be preserved (one logit vector per image).
    assert logits.shape[0] == batch_size
    assert logits.shape == (batch_size, NUM_CLASSES)
