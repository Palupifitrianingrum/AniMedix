# Unit test: CPU AMP disabling.
#
# On a CPU device the trainer must run with AMP (autocast + GradScaler)
# DISABLED, so the training loop executes on CPU without any code changes
# (Req 5.6 / 1.11). AMP is gated by a single switch, the `_amp_enabled(device)`
# helper, which returns True only when the device type is "cuda".
#
# Validates: Requirements 5.6
#
# The helper under test (`_amp_enabled`) lives in the notebook
# `training_pipeline.ipynb`, Section 6 training-loop cell with id
# `sec6-train-loop`. We load it by parsing the notebook JSON and exec-ing that
# cell into a dedicated namespace so the test targets the notebook's own
# implementation (the notebook file is NOT edited by this test).
#
# `_amp_enabled` normalizes its argument via `torch.device(...)`, so it
# genuinely needs torch; we skip the module gracefully when torch is absent and
# build real `torch.device` objects for the assertions.

import json
import os

import pytest

# Skip gracefully when torch is unavailable locally (present in the Colab/CI
# environment the notebook targets).
torch = pytest.importorskip("torch")

# --- Resolve paths -----------------------------------------------------------

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
_NOTEBOOK_PATH = os.path.normpath(
    os.path.join(_THIS_DIR, os.pardir, "training_pipeline.ipynb")
)
_CELL_ID = "sec6-train-loop"


def _load_amp_enabled(notebook_path, cell_id):
    """Parse the notebook and exec the identified code cell, returning
    `_amp_enabled`.

    The target cell defines helpers that reference `os` and other training
    utilities at call time, but `_amp_enabled` itself only needs `torch`
    (imported inside the cell). We exec the whole cell into an isolated
    namespace and pull out just the helper. Raises AssertionError if the cell
    or helper cannot be located so a misnamed/moved cell fails loudly.
    """
    with open(notebook_path, "r", encoding="utf-8") as fh:
        nb = json.load(fh)

    source = None
    for cell in nb.get("cells", []):
        if cell.get("id") == cell_id and cell.get("cell_type") == "code":
            source = "".join(cell.get("source", []))
            break

    assert source is not None, (
        f"Could not find code cell id={cell_id!r} in {notebook_path!r}"
    )

    namespace = {"__name__": "sec6_train_loop"}
    exec(compile(source, f"<{cell_id}>", "exec"), namespace)

    assert "_amp_enabled" in namespace, (
        f"cell id={cell_id!r} did not define `_amp_enabled`"
    )
    return namespace["_amp_enabled"]


_amp_enabled = _load_amp_enabled(_NOTEBOOK_PATH, _CELL_ID)


def test_amp_disabled_on_cpu_device():
    """AMP is disabled when training on a CPU device (Req 5.6)."""
    cpu_device = torch.device("cpu")
    assert _amp_enabled(cpu_device) is False


def test_amp_disabled_on_cpu_string():
    """The switch also accepts a device string and disables AMP for 'cpu'."""
    assert _amp_enabled("cpu") is False


def test_amp_enabled_only_for_cuda():
    """The switch enables AMP only for a cuda device type.

    We assert against a `torch.device("cuda")` object directly (no CUDA
    hardware required to construct it) so the gate's CUDA branch is covered
    even on a CPU-only host.
    """
    cuda_device = torch.device("cuda")
    assert _amp_enabled(cuda_device) is True
