"""B-roll index loading and tag-based matching utilities."""

from __future__ import annotations

import json
import logging
import unicodedata
from typing import Iterable

from config import BROLL_INDEX_PATH, FIXTURES_DIR
from models import BrollItem, BrollKind

logger = logging.getLogger(__name__)


def _normalize_text(text: str) -> str:
    """Lowercase and strip Romanian diacritics for fuzzy tag matching."""
    decomposed = unicodedata.normalize("NFKD", text.lower())
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def load_broll_index() -> list[BrollItem]:
    """Read assets/broll/index.json; fall back to fixture index if missing or empty."""
    for path, is_fallback in (
        (BROLL_INDEX_PATH, False),
        (FIXTURES_DIR / "broll-index.json", True),
    ):
        if path.exists():
            try:
                raw = json.loads(path.read_text(encoding="utf-8"))
                items = [BrollItem.model_validate(entry) for entry in raw]
                if items:
                    if is_fallback:
                        logger.warning(
                            "assets/broll/index.json missing or empty; using fixture broll-index.json (%d items)",
                            len(items),
                        )
                    return items
            except Exception as exc:
                logger.warning("Failed to parse %s: %s", path, exc)
    return []


def pick_best_broll_ids(
    items: list[BrollItem],
    kind: BrollKind,
    context_terms: Iterable[str],
    count: int = 1,
    exclude_ids: set[str] | None = None,
) -> list[str]:
    """Select the best matching b-roll IDs of a given kind using normalized tag overlap."""
    exclude = exclude_ids or set()
    candidates = [item for item in items if item.kind == kind and item.id not in exclude]
    if not candidates:
        candidates = [item for item in items if item.kind == kind]
    if not candidates:
        return []

    context_blob = _normalize_text(" ".join(context_terms))
    context_words = set(context_blob.split())

    def score_item(item: BrollItem) -> tuple[int, int]:
        exact_hits = 0
        partial_hits = 0
        for tag in item.tags:
            norm_tag = _normalize_text(tag)
            if norm_tag in context_blob:
                exact_hits += 2
            elif any(w in norm_tag or norm_tag in w for w in context_words if len(w) >= 3):
                partial_hits += 1
        return (exact_hits, partial_hits)

    ranked = sorted(candidates, key=score_item, reverse=True)
    return [item.id for item in ranked[:count]]


def validate_broll_selection(
    requested_ids: list[str],
    items: list[BrollItem],
    kind: BrollKind,
    context_terms: Iterable[str],
    min_count: int = 1,
    max_count: int = 2,
) -> list[str]:
    """Keep valid IDs of the requested kind and fill missing slots via tag matching."""
    valid_map = {item.id: item for item in items if item.kind == kind}
    cleaned: list[str] = []
    for bid in requested_ids:
        if bid in valid_map and bid not in cleaned:
            cleaned.append(bid)
        if len(cleaned) >= max_count:
            break

    if len(cleaned) < min_count:
        needed = min_count - len(cleaned)
        fallback = pick_best_broll_ids(
            items=items,
            kind=kind,
            context_terms=context_terms,
            count=needed,
            exclude_ids=set(cleaned),
        )
        cleaned.extend(fallback)

    return cleaned[:max_count]
