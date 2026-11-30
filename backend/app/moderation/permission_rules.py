import logging
from collections.abc import Iterable
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Literal

import celpy
from celpy import celtypes
from celpy.evaluation import CELEvalError, CELFunction, base_functions

from .. import models
from . import permission_snapshot

logger = logging.getLogger(__name__)

BUS_LEVELS = {None: 0, "none": 0, "see": 1, "talk": 2, "own": 3}
LIST_TARGETS = {
    "filesystems": ("Context", "filesystems"),
    "sockets": ("Context", "sockets"),
    "devices": ("Context", "devices"),
    "shared": ("Context", "shared"),
    "features": ("Context", "features"),
    "persistent": ("Context", "persistent"),
    "required_flatpak": ("Application", "required-flatpak"),
    "usb_enumerable": ("USB Devices", "enumerable"),
    "usb_hidden": ("USB Devices", "hidden"),
}
BUS_TARGETS = {"session": "Session Bus Policy", "system": "System Bus Policy"}
VERB_ARITY = {
    "grant": {1},
    "revoke": {1, 2},
    "replace": {2},
    "move": {2},
    "group": {3},
    "upgrade": {2},
    "change": {3},
}
MACROS = {"has", "all", "exists", "exists_one", "map", "filter"}

type Change = tuple[tuple[str, ...], Any, Any]
type Token = tuple[tuple[str, ...], int | None, str | None]


class RuleError(ValueError):
    pass


@dataclass(frozen=True)
class Verdict:
    decision: Literal["approved", "rejected"]
    rationale: str
    rules: list[dict[str, Any]]


@dataclass(frozen=True)
class Cover:
    token: Token
    grouped: bool = False


def flatten(differences: list[dict[str, Any]]) -> tuple[list[Change], bool]:
    changes: list[Change] = []
    complete = True

    def visit(path: tuple[str, ...], before: Any, after: Any) -> None:
        nonlocal complete
        if isinstance(before, dict) or isinstance(after, dict):
            before, after = before or {}, after or {}
            if not isinstance(before, dict) or not isinstance(after, dict):
                complete = False
                return
            for key in sorted(before.keys() | after.keys()):
                visit((*path, key), before.get(key), after.get(key))
        elif len(path) != 2:
            complete = False
        elif before != after:
            changes.append((path, before, after))

    for difference in differences:
        visit(tuple(difference["path"][1:]), difference["before"], difference["after"])
    return changes, complete


def _verdict(
    decision: Literal["approved", "rejected"], rules: list[models.PermissionRule]
) -> Verdict:
    return Verdict(
        decision,
        "\n\n".join(dict.fromkeys(rule.rationale for rule in rules)),
        [
            {"id": rule.id, "decision": rule.decision, "expression": rule.expression}
            for rule in rules
        ],
    )


def _canonical(path: tuple[str, ...], item: str) -> str:
    if path != ("Context", "filesystems"):
        return item
    name, _, mode = item.rpartition(":")
    return name if name and mode == "rw" else item


def _covers(pattern: str, name: str) -> bool:
    prefix = pattern.removesuffix(".*")
    return prefix != pattern and (name == prefix or name.startswith(f"{prefix}."))


def _owned_by_default(app_id: str, name: str) -> bool:
    return _covers(f"{app_id}.*", name) or _covers(
        f"org.mpris.MediaPlayer2.{app_id}.*", name
    )


def _text(value: Any) -> str:
    if not isinstance(value, str):
        raise TypeError(f"expected a string, got {value!r}")
    return str(value)


def _texts(value: Any) -> list[str]:
    if not isinstance(value, list):
        raise TypeError(f"expected a list of strings, got {value!r}")
    return [_text(item) for item in value]


def _level(value: Any, absent: bool = False) -> str | None:
    if value is None and absent:
        return None
    if value not in ("none", "see", "talk", "own"):
        raise ValueError(f"expected a none, see, talk or own level, got {value!r}")
    return str(value)


class Entries:
    def __init__(self, path: tuple[str, ...], left: list[str], right: list[str]):
        self.path = path
        self.left = [_canonical(path, item) for item in left]
        self.right = [_canonical(path, item) for item in right]
        left_entries, right_entries = set(self.left), set(self.right)
        self.kept = left_entries & right_entries
        self.removed = left_entries - right_entries
        self.added = right_entries - left_entries

    def _entry(self, value: Any) -> str:
        entry = _text(value)
        if _canonical(self.path, entry) != entry:
            raise ValueError(f"write {_canonical(self.path, entry)!r}, not {entry!r}")
        return entry

    def _cover(
        self, removed: Any, added: Any, kept: Any = (), grouped: bool = False
    ) -> list[Cover]:
        removed = {self._entry(item) for item in removed}
        added = {self._entry(item) for item in added}
        kept = {self._entry(item) for item in kept}
        if (
            not removed <= self.removed
            or not added <= self.added
            or not kept <= self.kept
            or grouped
            and not self._unambiguous(removed | added, kept)
        ):
            return []
        return [Cover((self.path, 0, item), grouped) for item in sorted(removed)] + [
            Cover((self.path, 1, item), grouped) for item in sorted(added)
        ]

    def _unambiguous(self, changed: set[str], kept: set[str]) -> bool:
        if self.path[0] != "Context":
            return True

        def name(item: str) -> str | None:
            return permission_snapshot._context_entry_name(self.path[1], item)

        names = {name(item) for item in changed}
        return None not in names and not any(
            name(item) in names and item not in changed and item not in kept
            for item in (*self.left, *self.right)
        )

    def grant(self, entry: Any) -> list[Cover]:
        return self._cover([], [entry])

    def revoke(self, entry: Any) -> list[Cover]:
        return self._cover([entry], [])

    def replace(self, old: Any, new: Any) -> list[Cover]:
        return self._cover([old], [new])

    def move(self, source: Any, target: Any) -> list[Cover]:
        source, target = self._entry(source), self._entry(target)
        if not source.endswith("/") or not target.endswith("/"):
            raise ValueError("move prefixes end with /")
        return [
            cover
            for item in sorted(self.removed)
            if item.startswith(source)
            for cover in self._cover([item], [target + item.removeprefix(source)])
        ]

    def group(self, removed: Any, added: Any, kept: Any) -> list[Cover]:
        return self._cover(_texts(removed), _texts(added), _texts(kept), True)


class Bus:
    def __init__(
        self,
        group: str,
        changes: dict[str, tuple[str | None, str | None]],
        app_id: str,
    ):
        self.group = group
        self.changes = changes
        self.app_id = app_id

    def _matching(self, name: Any) -> list[tuple[str, str | None, str | None]]:
        name = _text(name)
        if "=" in name:
            raise ValueError("bus rules need the bare bus name, without a value")
        prefix = name.removesuffix(".*")
        if prefix == name:
            return [(name, *self.changes[name])] if name in self.changes else []
        skip = self.group == "Session Bus Policy" and not _owned_by_default(
            self.app_id, prefix
        )
        return [
            (item, *levels)
            for item, levels in sorted(self.changes.items())
            if _covers(name, item)
            and not (skip and _owned_by_default(self.app_id, item))
        ]

    def _cover(self, name: str) -> Cover:
        return Cover(((self.group, name), None, None))

    def upgrade(self, name: Any, level: Any) -> list[Cover]:
        level = _level(level)
        return [
            self._cover(item)
            for item, before, after in self._matching(name)
            if after == level
            and before in BUS_LEVELS
            and BUS_LEVELS[after] > BUS_LEVELS[before]
        ]

    def revoke(self, name: Any, level: Any) -> list[Cover]:
        level = _level(level)
        return [
            self._cover(item)
            for item, before, after in self._matching(name)
            if before == level and after is None
        ]

    def change(self, name: Any, old: Any, new: Any) -> list[Cover]:
        old, new = _level(old, True), _level(new, True)
        return [
            self._cover(item)
            for item, before, after in self._matching(name)
            if before == old and after == new
        ]


def _verb(name: str):
    def call(target: Any, *args: Any) -> celtypes.ListType:
        method = getattr(target, name, None)
        if not isinstance(target, (Entries, Bus)) or method is None:
            raise TypeError(f"{name} does not apply to {target!r}")
        return celtypes.ListType(method(*args))

    return call


ENVIRONMENT = celpy.Environment()
FUNCTIONS: dict[str, CELFunction] = {name: _verb(name) for name in VERB_ARITY}
VARIABLES = {*LIST_TARGETS, *BUS_TARGETS, "app_id"}


@lru_cache(maxsize=256)
def _program(expression: str) -> tuple[celpy.Runner, Any, frozenset[str]]:
    try:
        tree = ENVIRONMENT.compile(expression)
    except celpy.CELParseError as exc:
        raise RuleError(f"invalid expression: {exc}") from exc
    names = frozenset(str(node.children[0]) for node in tree.find_data("ident"))
    return ENVIRONMENT.program(tree, functions=FUNCTIONS), tree, names & VARIABLES


def _run(expression: str, activation: dict[str, Any]) -> set[Cover]:
    try:
        result = _program(expression)[0].evaluate(activation)
    except CELEvalError as exc:
        result = exc
    if isinstance(result, CELEvalError):
        details = result.args[2] if len(result.args) > 2 else None
        raise RuleError("; ".join(map(str, details)) if details else result.args[0])
    if not isinstance(result, list):
        raise RuleError("a rule returns a list of changes")
    return {item for item in result if isinstance(item, Cover)}


def _activation(
    changes: list[Change], app_id: str
) -> tuple[dict[str, Any], set[str], set[Token], dict[tuple[str, ...], Entries], bool]:
    complete = True
    lists: dict[tuple[str, ...], Entries] = {}
    buses: dict[str, dict[str, tuple[str | None, str | None]]] = {
        group: {} for group in BUS_TARGETS.values()
    }
    required: set[Token] = set()
    for path, before, after in changes:
        if isinstance(before, list) or isinstance(after, list):
            left = [] if before is None else before
            right = [] if after is None else after
            if (
                not isinstance(left, list)
                or not isinstance(right, list)
                or not all(isinstance(item, str) for item in (*left, *right))
            ):
                complete = False
                continue
            entries = Entries(path, left, right)
            if len(set(entries.left)) != len(left) or len(set(entries.right)) != len(
                right
            ):
                complete = False
            if not entries.removed and not entries.added:
                continue
            lists[path] = entries
            required |= {(path, 0, item) for item in entries.removed}
            required |= {(path, 1, item) for item in entries.added}
        elif (
            path[0] in buses
            and (before is None or isinstance(before, str))
            and (after is None or isinstance(after, str))
        ):
            buses[path[0]][path[1]] = (before, after)
            required.add((path, None, None))
        else:
            complete = False
    activation: dict[str, Any] = {
        name: lists.get(path) or Entries(path, [], [])
        for name, path in LIST_TARGETS.items()
    }
    activation |= {
        name: Bus(group, buses[group], app_id) for name, group in BUS_TARGETS.items()
    }
    activation["app_id"] = celtypes.StringType(app_id)
    changed = {name for name, path in LIST_TARGETS.items() if path in lists}
    changed |= {name for name, group in BUS_TARGETS.items() if buses[group]}
    return activation, changed, required, lists, complete


def check(expression: str) -> None:
    tree = _program(expression)[1]
    bound = set()
    for node in tree.find_data("member_dot_arg"):
        if node.children[1] in MACROS and len(node.children) > 2:
            first = node.children[2].children[0]
            values = list(first.scan_values(lambda _: True))
            if len(values) == 1 and next(first.find_data("ident"), None):
                bound.add(str(values[0]))
    for node in tree.iter_subtrees():
        if node.data in ("ident", "dot_ident"):
            name = str(node.children[-1])
            if name not in VARIABLES | bound:
                raise RuleError(f"unknown name {name!r}")
        elif node.data in ("ident_arg", "dot_ident_arg", "member_dot_arg"):
            receiver = node.data == "member_dot_arg"
            name = str(node.children[1 if receiver else 0])
            arguments = node.children[2 if receiver else 1 :]
            count = len(arguments[0].children) if arguments else 0
            if name in VERB_ARITY:
                if count - (not receiver) not in VERB_ARITY[name]:
                    raise RuleError(f"wrong number of arguments to {name}")
            elif name not in base_functions and name not in MACROS:
                raise RuleError(f"unknown function {name!r}")
    _run(expression, _activation([], "")[0])


def dry_run(expression: str, differences: list[dict[str, Any]], app_id: str) -> None:
    _run(expression, _activation(flatten(differences)[0], app_id)[0])


def evaluate(
    differences: list[dict[str, Any]],
    rules: Iterable[models.PermissionRule],
    app_id: str,
) -> Verdict | None:
    changes, complete = flatten(differences)
    activation, changed, required, lists, valid = _activation(changes, app_id)
    order = {path: index for index, (path, _, _) in enumerate(changes)}
    matched: list[tuple[int, models.PermissionRule]] = []
    covered: set[Token] = set()
    grouped: set[Token] = set()
    for rule in rules:
        if not rule.enabled:
            continue
        try:
            if not _program(rule.expression)[2] & changed:
                continue
            covers = _run(rule.expression, activation)
        except RuleError as exc:
            logger.warning(
                "Permission rule failed",
                extra={"rule_id": rule.id, "error": str(exc)},
            )
            complete = False
            continue
        if not covers:
            continue
        matched.append((min(order[cover.token[0]] for cover in covers), rule))
        if rule.decision == "approved":
            covered |= {cover.token for cover in covers}
            grouped |= {cover.token for cover in covers if cover.grouped}
    matched.sort(key=lambda item: item[0])
    rejecting = [rule for _, rule in matched if rule.decision == "rejected"]
    if rejecting:
        return _verdict("rejected", rejecting)
    for path, entries in lists.items():
        for side, items in enumerate((entries.left, entries.right)):
            remaining = [item for item in items if (path, side, item) not in grouped]
            names = (
                [
                    permission_snapshot._context_entry_name(path[1], item)
                    for item in remaining
                ]
                if path[0] == "Context"
                else remaining
            )
            if None in names or len(set(names)) != len(names):
                complete = False
    if complete and valid and changes and matched and required <= covered:
        return _verdict("approved", [rule for _, rule in matched])
    return None
