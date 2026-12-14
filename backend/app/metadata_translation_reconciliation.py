"""Decide which saved edits can be written without replacing another translation."""

from collections import Counter
from dataclasses import dataclass

from .metadata_translations import MetadataDocument, MetadataError, TranslationUnit


@dataclass
class Reconciliation:
    apply: dict[str, str]  # Current document IDs, which may differ after a rebase.
    satisfied: set[str]  # Original IDs for recognizing edits accepted in review.
    retain: list[TranslationUnit]


def matching_units(original: MetadataDocument, current: MetadataDocument | None):
    def identity(unit):
        return unit.field, unit.context, unit.source

    old = original.units()
    latest = current.units() if current is not None else []
    old_counts = Counter(map(identity, old))
    counts = Counter(map(identity, latest))
    by_identity = {identity(unit): unit for unit in latest}
    aligned = current is not None and (original.anchored_to or original) is (
        current.anchored_to or current
    )
    matches = {}
    for unit in old:
        key = identity(unit)
        match = (
            current.nodes[unit.id].unit
            if aligned and current is not None
            else (by_identity[key] if old_counts[key] == counts[key] == 1 else None)
        )
        if match is not None and identity(match) == key:
            matches[unit.id] = match
    return matches


def project_review(original: MetadataDocument, content: bytes):
    try:
        aligned = original.with_pending(content)
    except MetadataError as conflict:
        try:
            branch = MetadataDocument(content, original.app_id, original.locale)
        except MetadataError:
            raise conflict from None
        if branch.license != original.license:
            raise
    else:
        if aligned.license != original.license:
            raise MetadataError("source_changed")
        return aligned, None
    matches = matching_units(original, branch)
    translations = {
        key: unit.translation
        for key, unit in matches.items()
        if unit.translation != original.nodes[key].unit.translation
    }
    projected = original.apply(translations) if translations else original.content
    return original.with_pending(projected), {
        key: unit.id for key, unit in matches.items()
    }


def reconcile(
    original: MetadataDocument,
    current: MetadataDocument | None,
    changes: dict[str, str],
    *,
    expected: dict[str, str] | None = None,
) -> Reconciliation:
    """Compare each proposed text with the value seen at save time."""
    matches = matching_units(original, current)
    result = Reconciliation({}, set(), [])
    for unit in original.units():
        if unit.id not in changes:
            continue
        text = changes[unit.id]
        match = matches.get(unit.id)
        if match is None:
            result.retain.append(unit.model_copy(update={"translation": text}))
        elif match.translation == text:
            result.satisfied.add(unit.id)
        elif match.translation == (expected or {}).get(unit.id, unit.translation):
            result.apply[match.id] = text
        else:
            result.retain.append(unit.model_copy(update={"translation": text}))
    return result
