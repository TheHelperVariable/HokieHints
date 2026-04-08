"""
Debug relay — in-memory store for the last page-scan pipeline snapshot.

Stores every observable at each stage so GET /api/debug/last-scan can
return a complete picture of what the extension sent, what ARC saw,
what ARC returned, and how many questions were parsed out.
"""

from __future__ import annotations

from typing import Any

# Single shared snapshot — overwritten on every /api/page-scan call.
_snap: dict[str, Any] = {}


def record(**kwargs: Any) -> None:
    """Merge kwargs into the current snapshot."""
    _snap.update(kwargs)


def reset() -> None:
    """Clear previous snapshot at the start of a new scan."""
    _snap.clear()


def snapshot() -> dict[str, Any]:
    """Return a copy of the current snapshot."""
    return dict(_snap)
