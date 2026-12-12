"""Read and edit translations in recipe-owned AppStream metainfo."""

import codecs
import copy
import re
from collections import defaultdict
from dataclasses import dataclass
from io import BytesIO
from itertools import zip_longest
from xml.sax.saxutils import escape

from lxml import etree
from pydantic import BaseModel

LANG = "{http://www.w3.org/XML/1998/namespace}lang"
MAX_XML_BYTES = 1_000_000
XML_MARKUP = re.compile(
    r"""<!--.*?-->|<!\[CDATA\[.*?\]\]>|<\?.*?\?>|<(?:[^>'\"]++|'[^']*'|\"[^\"]*\")*>""",
    re.DOTALL,
)
LOCALE_PATTERN = r"^[a-z]{2,3}(?:[-_][A-Za-z0-9]{2,8})*(?:@[a-z]+)?$"
INVALID_XML_CHARACTERS = re.compile(
    r"[^\x09\x0a\x0d\x20-\ud7ff\ue000-\ufffd\U00010000-\U0010ffff]"
)
TEXT_FIELDS = {
    "name",
    "summary",
    "name_variant_suffix",
    "developer_name",
}
QUEUE_FIELDS = {"summary", "description", "keywords", "caption"}


class MetadataError(ValueError):
    pass


class ObsoleteReleaseBranch(MetadataError):
    pass


class TranslationUnit(BaseModel):
    id: str
    field: str
    context: str
    source: str
    translation: str
    markup: bool = False


class SharedTranslationUnit(TranslationUnit):
    version: str
    last_editor_id: int | None = None


def normalize_locale(locale: str) -> str:
    if not re.fullmatch(LOCALE_PATTERN, locale):
        raise MetadataError("invalid_locale")
    language, separator, modifier = locale.partition("@")
    parts = language.replace("-", "_").split("_")
    for index in range(1, len(parts)):
        part = parts[index]
        if len(part) == 2 and part.isalpha():
            parts[index] = part.upper()
        elif len(part) == 4 and part.isalpha():
            parts[index] = part.title()
        else:
            parts[index] = part.lower()
    return "_".join(parts) + separator + modifier


def _locale_key(locale: str) -> str:
    try:
        return normalize_locale(locale)
    except MetadataError:
        return locale


def _language(node) -> str | None:
    for ancestor in (node, *node.iterancestors()):
        if value := ancestor.get(LANG):
            return value.replace("-", "_")
    return None


def _translatable(node) -> bool:
    return not any(
        ancestor.get("translate") == "no" for ancestor in (node, *node.iterancestors())
    )


def _inner_xml(node) -> str:
    return escape(node.text or "") + "".join(
        etree.tostring(child, encoding="unicode") for child in node
    )


def _keywords(node, locale):
    return [
        child
        for child in node.iterfind("keyword")
        if (_locale_key(lang) if (lang := child.get(LANG)) else None) == locale
    ]


def _keyword_text(children):
    return "\n".join(child.text or "" for child in children)


def _element_spans(tree, source):
    """Match opening tags to the validated tree in document order."""
    elements = tree.iter(etree.Element)
    stack = []
    previous = 0
    for token in XML_MARKUP.finditer(source):
        start = token.start()
        gap = source[previous:start]
        previous = token.end()
        if token[0].startswith(("<?", "<!")):
            continue
        if token[0].startswith("</"):
            if not stack:
                raise MetadataError("unsupported_metadata")
            node, start, gap = stack.pop()
        else:
            node = next(elements, None)
            if node is None:
                raise MetadataError("unsupported_metadata")
            if not token[0].endswith("/>"):
                stack.append((node, start, gap))
                continue
        yield node, start, token.end(), gap
    if stack or next(elements, None) is not None:
        raise MetadataError("unsupported_metadata")


def _value(node, field: str, markup: bool) -> str:
    if node is None:
        return ""
    if field == "keywords":
        return _keyword_text(_keywords(node, None))
    return _inner_xml(node).strip() if markup else (node.text or "").strip()


def _sibling_translations(parent):
    sources = defaultdict(list)
    localized = defaultdict(list)
    matches = defaultdict(dict)
    for node in parent:
        if lang := node.get(LANG):
            previous = sources[node.tag]
            localized[node.tag, _locale_key(lang)].append(
                (previous[-1] if previous else None, node)
            )
        else:
            sources[node.tag].append(node)
    for (tag, locale), entries in localized.items():
        complete = len(entries) == len(sources[tag])
        for index, (previous, translated) in enumerate(entries):
            source = sources[tag][index] if complete else previous
            if source is not None:
                matches[source][locale] = (
                    translated if locale not in matches[source] else None
                )
    return matches


@dataclass
class UnitNode:
    unit: TranslationUnit
    source: etree._Element
    translated: etree._Element | None


class MetadataDocument:
    def __init__(self, content: bytes, app_id: str, locale: str | None):
        self.anchored_to: MetadataDocument | None = None
        self.app_id = app_id
        self.locale = normalize_locale(locale) if locale is not None else None
        self.content = content
        if len(content) > MAX_XML_BYTES:
            raise MetadataError("metadata_too_large")
        try:
            self.tree = etree.parse(
                BytesIO(content),
                etree.XMLParser(resolve_entities=False, no_network=True),
            )
        except etree.XMLSyntaxError as error:
            raise MetadataError("invalid_metadata") from error
        root = self.tree.getroot()
        if self.tree.docinfo.doctype or root.tag != "component":
            raise MetadataError("unsupported_metadata")
        component_id = root.findtext("id")
        if component_id != app_id and not (
            root.get("type") in ("desktop", "desktop-application")
            and component_id == f"{app_id}.desktop"
        ):
            raise MetadataError("wrong_component")
        self.source_locale = (root.get(LANG) or "en").replace("-", "_")
        if self.locale == self.source_locale or (
            self.source_locale == "en" and self.locale == "en_US"
        ):
            raise MetadataError("source_locale")
        # A root xml:lang also sets the language of unmarked children.
        if root.get(LANG):
            raise MetadataError("unsupported_metadata")
        if root.xpath(
            ".//description[@xml:lang] | .//ul[@xml:lang] | .//ol[@xml:lang]"
        ):
            raise MetadataError("unsupported_metadata")
        self.license = (root.findtext("metadata_license") or "").strip()
        self.nodes: dict[str, UnitNode] = {}
        self.siblings = {}
        self.ambiguous_locales: set[str] = set()
        self.latest_stable_release = next(
            (
                release
                for release in root.iterfind("releases/release")
                if release.get("type", "stable") == "stable"
            ),
            None,
        )
        for node in root.iter():
            if (
                not isinstance(node.tag, str)
                or _language(node)
                or not _translatable(node)
            ):
                continue
            parent = node.getparent()
            if parent is None:
                continue
            field = None
            context = ""
            markup = False
            if parent is root and node.tag in TEXT_FIELDS:
                field = node.tag
            elif parent.tag == "developer" and node.tag == "name":
                field = "developer_name"
            elif node.tag == "caption" and parent.tag == "screenshot":
                field = "caption"
                context = str(list(parent.getparent()).index(parent) + 1)
            elif node.tag == "keywords" and parent is root:
                if not _keywords(node, None):
                    continue
                field = "keywords"
            elif node.tag == "name" and parent.tag == "agreement_section":
                field = "agreement"
                context = parent.get("type", "")
            elif node.tag in {"p", "li", "heading"}:
                description = next(
                    (a for a in node.iterancestors() if a.tag == "description"), None
                )
                if description is None:
                    continue
                owner = description.getparent()
                if owner is root:
                    field = "description"
                elif (
                    self.latest_stable_release is not None
                    and owner is self.latest_stable_release
                ):
                    field = "release"
                    context = self.latest_stable_release.get("version", "")
                elif owner.tag == "agreement_section":
                    field = "agreement"
                    context = owner.get("type", "")
                markup = True
            if field is None:
                continue
            if any(not _translatable(child) for child in node.iterdescendants()):
                continue
            if parent not in self.siblings:
                self.siblings[parent] = _sibling_translations(parent)
            siblings = self.siblings[parent].get(node, {})
            self.ambiguous_locales.update(
                language for language, match in siblings.items() if match is None
            )
            translated = siblings.get(self.locale)
            if self.locale in siblings and translated is None:
                raise MetadataError("ambiguous_translations")
            if translated is not None and any(
                not _translatable(child) for child in translated.iter()
            ):
                continue
            key = self.tree.getpath(node)
            translation = _value(translated, field, markup)
            if field == "keywords" and self.locale:
                children = _keywords(node, self.locale)
                if children:
                    translation = "\n".join(
                        filter(None, (translation, _keyword_text(children)))
                    )
            unit = TranslationUnit(
                id=key,
                field=field,
                context=context,
                source=_value(node, field, markup),
                translation=translation,
                markup=markup,
            )
            self.nodes[key] = UnitNode(unit, node, translated)

    def missing_counts(self, fields: set[str] | None = None):
        counts = {}
        blocked = {"en", "en_US"}
        total = 0
        for entry in self.nodes.values():
            included = fields is None or entry.unit.field in fields
            total += included
            present = set()
            for locale, node in (
                self.siblings[entry.source.getparent()].get(entry.source, {}).items()
            ):
                if not re.fullmatch(LOCALE_PATTERN, locale):
                    continue
                if node is None:
                    blocked.add(locale)
                elif included and (
                    any(not _translatable(child) for child in node.iter())
                    or _value(node, entry.unit.field, entry.unit.markup).strip()
                ):
                    present.add(locale)
            if included and entry.unit.field == "keywords":
                for child in entry.source.iterfind("keyword"):
                    lang = child.get(LANG)
                    if (
                        lang
                        and re.fullmatch(LOCALE_PATTERN, lang)
                        and (child.text or "").strip()
                    ):
                        present.add(_locale_key(lang))
            for locale in present:
                counts[locale] = counts.get(locale, 0) - 1
        counts = {locale: total + delta for locale, delta in counts.items()}
        counts["*"] = total
        counts.update(dict.fromkeys(blocked, 0))
        return counts

    def units(self) -> list[TranslationUnit]:
        priority = {"summary": 0, "description": 1}
        return sorted(
            (node.unit for node in self.nodes.values()),
            key=lambda unit: priority.get(unit.field, 2),
        )

    @staticmethod
    def release_unit_ids(keys):
        return {key for key in keys if key.startswith("/component/releases/")}

    def obsolete_releases(self):
        return [
            etree.tostring(release, with_tail=False)
            for release in self.tree.iterfind("releases/release")
            if release is not self.latest_stable_release
        ]

    def with_pending(self, content: bytes, *, unpublished=False) -> "MetadataDocument":
        try:
            pending = MetadataDocument(content, self.app_id, self.locale)
        except MetadataError as error:
            raise MetadataError("source_changed") from error
        if unpublished and self.obsolete_releases() != pending.obsolete_releases():
            raise ObsoleteReleaseBranch("source_changed")
        original_nodes = list(self.nodes.values())
        pending_nodes = list(pending.nodes.values())
        if len(original_nodes) != len(pending_nodes):
            raise MetadataError("source_changed")
        anchored = {}
        for original, updated in zip(original_nodes, pending_nodes, strict=True):
            if (
                original.unit.field,
                original.unit.context,
                original.unit.source,
            ) != (updated.unit.field, updated.unit.context, updated.unit.source):
                raise MetadataError("source_changed")
            # Inserting translated siblings shifts XPath indexes.
            updated.unit.id = original.unit.id
            anchored[original.unit.id] = updated
        pending.nodes = anchored
        pending.anchored_to = self
        return pending

    def apply(self, changes: dict[str, str]) -> bytes:
        if self.locale is None:
            raise MetadataError("invalid_locale")
        if not changes or changes.keys() - self.nodes.keys():
            raise MetadataError("invalid_units")
        if any(INVALID_XML_CHARACTERS.search(value) for value in changes.values()):
            raise MetadataError("invalid_characters")
        if sum(len(value.encode()) for value in changes.values()) > MAX_XML_BYTES:
            raise MetadataError("metadata_too_large")
        replacements = {}
        additions = defaultdict(list)
        moves = {}
        for key, value in changes.items():
            entry = self.nodes[key]
            value = value.strip()
            keywords = entry.unit.field == "keywords"
            if value == entry.unit.translation and not (
                keywords and entry.translated is not None
            ):
                continue
            if keywords:
                words = [line.strip() for line in value.splitlines() if line.strip()]
                if len(words) != len(set(words)):
                    raise MetadataError("invalid_keywords")
                existing = _keywords(entry.source, self.locale)
                if entry.translated is not None:
                    replacements[entry.translated] = None
                anchor = (existing or entry.source.findall("keyword"))[-1]
                for old, word in zip_longest(existing, words):
                    if old is not None and word is not None and old.text == word:
                        continue
                    child = None
                    if word:
                        child = etree.Element("keyword")
                        child.set(LANG, self.locale)
                        child.text = word
                    if old is not None:
                        replacements[old] = child
                    else:
                        additions[anchor].append(child)
                continue
            replacement = None
            if value:
                replacement = copy.deepcopy(entry.source)
                for child in list(replacement):
                    replacement.remove(child)
                replacement.text = None
                replacement.set(LANG, self.locale)
                if entry.unit.markup:
                    try:
                        fragment = etree.fromstring(
                            f"<translation>{value}</translation>".encode(),
                            etree.XMLParser(resolve_entities=False, no_network=True),
                        )
                    except etree.XMLSyntaxError as error:
                        raise MetadataError("invalid_markup") from error
                    for child in fragment.iterdescendants():
                        if child.tag not in {"em", "code"} or child.attrib:
                            raise MetadataError("invalid_markup")
                    # Inline code frequently contains placeholders or commands.
                    original_code = sorted(
                        "".join(e.itertext()) for e in entry.source.iter("code")
                    )
                    if (
                        sorted("".join(e.itertext()) for e in fragment.iter("code"))
                        != original_code
                    ):
                        raise MetadataError("changed_code")
                    replacement.text = fragment.text
                    for child in list(fragment):
                        replacement.append(child)
                else:
                    replacement.text = value
            parent = entry.source.getparent()
            if entry.translated is not None:
                if replacement is None:
                    # After deletion, position alone can't identify the remaining translations.
                    # Move each beside its original first, even if it isn't editable.
                    for source, siblings in _sibling_translations(parent).items():
                        if (
                            source.tag != entry.source.tag
                            or self.locale not in siblings
                        ):
                            continue
                        translated = siblings[self.locale]
                        if translated is None:
                            raise MetadataError("ambiguous_translations")
                        if source.getnext() is not translated:
                            moves[translated] = source
                replacements[entry.translated] = replacement
            elif replacement is not None:
                additions[entry.source].append(replacement)
        for translated, source in moves.items():
            replacement = replacements.get(translated, translated)
            if replacement is not None:
                additions[source].append(replacement)
            replacements[translated] = None
        if not replacements and not additions:
            raise MetadataError("no_changes")
        return self._serialize(replacements, additions)

    def _serialize(self, replacements, additions) -> bytes:
        encoding = self.tree.docinfo.encoding
        prefix = b""
        for bom, codec in (
            (codecs.BOM_UTF32_LE, "UTF-32LE"),
            (codecs.BOM_UTF32_BE, "UTF-32BE"),
            (codecs.BOM_UTF16_LE, "UTF-16LE"),
            (codecs.BOM_UTF16_BE, "UTF-16BE"),
            (codecs.BOM_UTF8, "UTF-8"),
        ):
            if self.content.startswith(bom):
                prefix, encoding = bom, codec
                break
            if self.content.startswith("<".encode(codec)) and codec != "UTF-8":
                encoding = codec
                break
        # Inspect markup without asking Python to decode a libxml2 encoding
        # alias. Latin-1 maps single bytes one-to-one, including UTF-8 bytes.
        markup_codec = (
            encoding if encoding.startswith(("UTF-16", "UTF-32")) else "latin-1"
        )
        source = self.content[len(prefix) :].decode(markup_codec)

        def render(node):
            return etree.tostring(
                node, encoding=encoding, xml_declaration=False, with_tail=False
            ).decode(markup_codec)

        # Serialize only translations, preserving original bytes between edits.
        cursor = 0
        parts = []
        for node, start, end, gap in _element_spans(self.tree, source):
            if node not in replacements and node not in additions:
                continue
            indent = re.search(r"(?:\r\n|[\r\n])[ \t]*\Z", gap)
            separator = indent[0] if indent else ""
            replacement = replacements.get(node)
            if node not in replacements:
                start = end
            elif replacement is None:
                start -= len(separator)
            if start < cursor:
                raise MetadataError("unsupported_metadata")
            parts.append(source[cursor:start])
            if replacement is not None:
                parts.append(render(replacement))
            for child in additions.get(node, ()):
                parts.extend((separator, render(child)))
            cursor = end
        parts.append(source[cursor:])
        if sum(map(len, parts)) > MAX_XML_BYTES:
            raise MetadataError("metadata_too_large")
        result = prefix + "".join(parts).encode(markup_codec)
        if len(result) > MAX_XML_BYTES:
            raise MetadataError("metadata_too_large")
        return result
