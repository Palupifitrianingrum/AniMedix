# Feature: ai-model-training-pipeline — test support (Task 15.1)
"""Pytest conftest for the AI training-pipeline test suite.

Ensures the ``tests`` directory itself is importable as a flat module path so
tests can ``import notebook_harness`` (the shared companion harness) regardless
of the directory pytest is invoked from. The ``tests`` package ships an
``__init__.py``, so without this the sibling harness module would not be on
``sys.path`` for a bare top-level import.
"""

import os
import sys

_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)
