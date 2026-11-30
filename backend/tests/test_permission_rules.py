import json
import os
import sys
from pathlib import Path

import pytest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.append(ROOT_DIR)

from app import models
from app.moderation.permission_rules import check, evaluate

HISTORY = json.loads(
    (Path(__file__).parent / "data" / "permission_rule_history.json").read_text()
)

APP = "org.example.App"
SESSION = "Session Bus Policy"
TRAY = "org.kde.StatusNotifierWatcher"
NOTIFICATIONS = "org.freedesktop.Notifications"


def rule(id, decision, expression, enabled=True):
    return models.PermissionRule(
        id=id,
        decision=decision,
        expression=expression,
        rationale=f"{decision} {expression}",
        enabled=enabled,
    )


RULES = [
    rule(1, "approved", f'session.upgrade("{TRAY}", "talk")'),
    rule(2, "rejected", f'session.upgrade("{NOTIFICATIONS}", "talk")'),
    rule(3, "approved", 'sockets.grant("pulseaudio")'),
]


def change(path, before, after):
    return {"path": ["x86_64", *path], "before": before, "after": after}


def verdict_of(differences, rules, app_id=APP):
    verdict = evaluate(differences, rules, app_id)
    return verdict.decision if verdict else None


@pytest.mark.parametrize(
    "differences",
    [
        [change([SESSION, TRAY], None, "talk")],
        [change([SESSION], None, {TRAY: "talk"})],
        [change([SESSION, TRAY], "see", "talk")],
    ],
)
def test_covered_grants_are_approved(differences):
    verdict = evaluate(differences, RULES, APP)
    assert verdict is not None
    assert (verdict.decision, verdict.rationale) == ("approved", RULES[0].rationale)
    assert [item["id"] for item in verdict.rules] == [1]


def test_rejection_wins_over_approvals_and_unrelated_changes():
    verdict = evaluate(
        [
            change(["Context", "sockets"], ["x11"], ["wayland"]),
            change([SESSION], None, {NOTIFICATIONS: "talk", TRAY: "talk"}),
        ],
        RULES,
        APP,
    )
    assert verdict is not None
    assert (verdict.decision, verdict.rationale) == ("rejected", RULES[1].rationale)
    assert verdict.rules == [
        {"id": 2, "decision": "rejected", "expression": RULES[1].expression}
    ]


@pytest.mark.parametrize(
    ("differences", "rules"),
    [
        ([change([SESSION], None, {TRAY: "talk", "org.example.Other": "talk"})], RULES),
        ([change(["Context", "sockets"], ["x11"], ["pulseaudio"])], RULES),
        (
            [change(["Context", "sockets"], ["x11", "wayland"], ["wayland", "x11"])],
            RULES,
        ),
        ([change([SESSION, TRAY], "own", "talk")], RULES),
        ([change([SESSION, NOTIFICATIONS], "talk", None)], RULES),
        ([change([SESSION, TRAY], None, "own")], RULES),
        (
            [change([SESSION, TRAY], None, "talk")],
            [rule(1, "approved", f'session.upgrade("{TRAY}", "talk")', False)],
        ),
        ([], RULES),
    ],
)
def test_changes_outside_the_rules_stay_with_moderators(differences, rules):
    assert evaluate(differences, rules, APP) is None


PIPEWIRE = 'filesystems.replace("xdg-run/pipewire-0", "xdg-run/pipewire-0:ro")'


@pytest.mark.parametrize(
    ("before", "after", "expression", "expected"),
    [
        (
            ["home", "xdg-run/pipewire-0"],
            ["home", "xdg-run/pipewire-0:ro"],
            PIPEWIRE,
            "approved",
        ),
        (
            ["home", "xdg-run/pipewire-0:ro"],
            ["home", "xdg-run/pipewire-0"],
            PIPEWIRE,
            None,
        ),
        (["other"], ["xdg-run/pipewire-0:ro"], PIPEWIRE, None),
        ([], ["xdg-run/pipewire-0:ro"], PIPEWIRE, None),
        (
            [],
            ["xdg-run/pipewire-0:ro"],
            'filesystems.grant("xdg-run/pipewire-0:ro")',
            "approved",
        ),
        (
            ["xdg-run/pipewire-0"],
            [],
            'filesystems.revoke("xdg-run/pipewire-0")',
            "approved",
        ),
        (["home", "xdg-run/pipewire-0"], ["xdg-run/pipewire-0:ro"], PIPEWIRE, None),
        (
            ["home", "home", "xdg-run/pipewire-0"],
            ["home", "xdg-run/pipewire-0:ro"],
            PIPEWIRE,
            None,
        ),
        (
            ["home", "!home", "xdg-run/pipewire-0"],
            ["!home", "home", "xdg-run/pipewire-0:ro"],
            PIPEWIRE,
            None,
        ),
    ],
)
def test_explicit_list_transitions(before, after, expression, expected):
    differences = [change(["Context", "filesystems"], before, after)]
    assert verdict_of(differences, [rule(4, "approved", expression)]) == expected


def test_destination_rule_does_not_cover_replacement_removal():
    differences = [change(["Context", "filesystems"], ["pipewire"], ["pipewire:ro"])]
    destination = rule(4, "approved", 'filesystems.grant("pipewire:ro")')
    transition = rule(5, "approved", 'filesystems.replace("pipewire", "pipewire:ro")')
    assert evaluate(differences, [destination], APP) is None
    assert verdict_of(differences, [destination, transition]) == "approved"
    transition.decision = "rejected"
    assert verdict_of(differences, [destination, transition]) == "rejected"
    transition.enabled = False
    assert evaluate(differences, [destination, transition], APP) is None


@pytest.mark.parametrize(
    ("decision", "expression", "before", "after", "expected"),
    [
        (
            "rejected",
            'filesystems.grant("xdg-run/app/com.discordapp.Discord")',
            [],
            ["xdg-run/app/com.discordapp.Discord:rw"],
            "rejected",
        ),
        (
            "approved",
            PIPEWIRE,
            ["xdg-run/pipewire-0:rw"],
            ["xdg-run/pipewire-0:ro"],
            "approved",
        ),
        ("approved", 'filesystems.grant("home")', ["home"], ["home:rw"], None),
        ("approved", 'filesystems.grant("home")', [], ["home", "home:rw"], None),
        (
            "approved",
            'filesystems.grant("xdg-run/pipewire-0:ro")',
            ["xdg-run/pipewire-0:rw"],
            ["xdg-run/pipewire-0:ro"],
            None,
        ),
        (
            "approved",
            'filesystems.group(["x"], ["x:ro"], [])',
            ["x"],
            ["x:ro"],
            "approved",
        ),
    ],
)
def test_bare_and_rw_filesystem_entries_match_alike(
    decision, expression, before, after, expected
):
    differences = [change(["Context", "filesystems"], before, after)]
    assert verdict_of(differences, [rule(4, decision, expression)]) == expected


@pytest.mark.parametrize(
    "before,after", [("own", "talk"), ("talk", None), (None, "talk")]
)
def test_exact_bus_transition_and_rejection_precedence(before, after):
    differences = [change([SESSION, TRAY], before, after)]
    levels = ", ".join(json.dumps(level) for level in (before, after))
    transition = rule(4, "approved", f'session.change("{TRAY}", {levels})')
    assert verdict_of(differences, [*RULES, transition]) == "approved"
    transition.decision = "rejected"
    assert verdict_of(differences, [*RULES, transition]) == "rejected"


MPRIS = rule(4, "rejected", 'session.change("org.mpris.MediaPlayer2.*", null, "own")')


@pytest.mark.parametrize(
    "name,expected",
    [
        ("org.mpris.MediaPlayer2.*", "rejected"),
        ("org.mpris.MediaPlayer2.gridplayer.*", "rejected"),
        ("org.mpris.MediaPlayer2.vlc", "rejected"),
        ("org.mpris.MediaPlayer2", "rejected"),
        ("org.mpris.MediaPlayer2Extra", None),
        ("org.mpris", None),
    ],
)
def test_bus_pattern_rule_covers_its_subnames(name, expected):
    assert verdict_of([change([SESSION, name], None, "own")], [MPRIS]) == expected


@pytest.mark.parametrize(
    "name,expected",
    [
        ("org.mpris.MediaPlayer2.org.example.App", None),
        ("org.mpris.MediaPlayer2.org.example.App.instance1", None),
        ("org.mpris.MediaPlayer2.org.example.AppExtra", "rejected"),
        ("org.mpris.MediaPlayer2.org.example", "rejected"),
    ],
)
def test_bus_pattern_rule_skips_names_the_app_owns_by_default(name, expected):
    assert verdict_of([change([SESSION, name], None, "own")], [MPRIS]) == expected


@pytest.mark.parametrize(
    "app_id,expected",
    [("org.example.Player", "approved"), ("org.example.Other", "rejected")],
)
def test_app_owned_pattern_covers_its_own_names(app_id, expected):
    owned = rule(
        5,
        "approved",
        'session.upgrade("org.mpris.MediaPlayer2." + app_id + ".*", "own")',
    )
    name = "org.mpris.MediaPlayer2.org.example.Player.instance1"
    differences = [change([SESSION, name], None, "own")]
    assert verdict_of(differences, [MPRIS, owned], app_id) == expected


DEVICES_INPUT = 'devices.group([], ["all", "if:all:!has-input-device", "input"], [])'


@pytest.mark.parametrize(
    "before,after,expected",
    [
        (["dri"], ["all", "if:all:!has-input-device", "dri", "input"], "approved"),
        ([], ["all", "if:all:!has-input-device", "input"], "approved"),
        (
            ["kvm", "dri"],
            ["kvm", "all", "if:all:!has-input-device", "dri", "input"],
            "approved",
        ),
        (["dri"], ["all", "dri"], None),
        (["dri"], ["input", "dri"], None),
        (
            ["dri"],
            ["if:all:!has-input-device", "all", "dri", "input"],
            "approved",
        ),
        (["dri"], ["all", "if:all:!has-usb-device", "dri", "input"], None),
        (["dri"], ["all", "if:all:!has-input-device", "input"], None),
        (["dri"], ["all", "if:all:!has-input-device", "dri", "input", "kvm"], None),
        (["dri"], ["all", "if:all:!has-input-device", "dri", "input", "input"], None),
        (
            ["dri", "kvm"],
            ["kvm", "all", "if:all:!has-input-device", "dri", "input"],
            "approved",
        ),
        (
            ["dri", "!all"],
            ["all", "if:all:!has-input-device", "dri", "input", "!all"],
            None,
        ),
        (
            ["dri", "if:all:false"],
            ["all", "if:all:!has-input-device", "dri", "input", "if:all:false"],
            None,
        ),
    ],
)
def test_grouped_device_delta_is_atomic_and_order_insensitive(before, after, expected):
    grouped = rule(5, "approved", DEVICES_INPUT)
    differences = [change(["Context", "devices"], before, after)]
    assert verdict_of(differences, [grouped]) == expected


def test_grouped_delta_composes_with_other_rules_and_rejection_wins():
    grouped = rule(5, "approved", DEVICES_INPUT)
    differences = [
        change(
            ["Context", "devices"],
            ["dri"],
            ["all", "if:all:!has-input-device", "dri", "input", "kvm"],
        )
    ]
    kvm = rule(6, "approved", 'devices.grant("kvm")')
    assert verdict_of(differences, [grouped, kvm]) == "approved"
    kvm.decision = "rejected"
    assert verdict_of(differences, [grouped, kvm]) == "rejected"
    kvm.decision = "approved"
    grouped.enabled = False
    assert evaluate(differences, [grouped, kvm], APP) is None
    grouped.enabled = True
    grouped.decision = "rejected"
    assert verdict_of(differences, [grouped, kvm]) == "rejected"


@pytest.mark.parametrize("before", [["home", "xdg-download"], ["xdg-download", "home"]])
@pytest.mark.parametrize(
    "after", [["home:ro", "xdg-download:ro"], ["xdg-download:ro", "home:ro"]]
)
def test_grouped_reduction_needs_both_endpoints(before, after):
    grouped = rule(
        5,
        "approved",
        'filesystems.group(["home", "xdg-download"], '
        '["home:ro", "xdg-download:ro"], [])',
    )
    exact = [change(["Context", "filesystems"], before, after)]
    assert verdict_of(exact, [grouped]) == "approved"
    partial = [change(["Context", "filesystems"], ["home"], ["home:ro"])]
    assert evaluate(partial, [grouped], APP) is None
    reverse = [
        change(
            ["Context", "filesystems"],
            ["home:ro", "xdg-download:ro"],
            ["home", "xdg-download"],
        )
    ]
    assert evaluate(reverse, [grouped], APP) is None


@pytest.mark.parametrize(
    ("before", "after", "expected"),
    [
        (["all", "dri"], ["all"], "approved"),
        (["dri"], [], None),
        (["all", "dri"], [], None),
        (["dri"], ["all"], None),
        (["all", "dri"], ["all", "kvm"], None),
        (["all", "dri", "kvm"], ["all"], None),
    ],
)
def test_grouped_removal_requires_unchanged_device(before, after, expected):
    grouped = rule(5, "approved", 'devices.group(["dri"], [], ["all"])')
    differences = [change(["Context", "devices"], before, after)]
    assert verdict_of(differences, [grouped]) == expected


@pytest.mark.parametrize(
    ("before", "after", "expected"),
    [
        (
            ["all"],
            ["all", "if:all:!has-input-device", "dri", "input"],
            "approved",
        ),
        (
            ["all", "kvm"],
            ["all", "if:all:!has-input-device", "dri", "input", "kvm"],
            "approved",
        ),
        ([], ["all", "if:all:!has-input-device", "dri", "input"], None),
        (["all"], ["if:all:!has-input-device", "dri", "input"], None),
        (["all"], ["all", "if:all:!has-input-device", "input"], None),
        (
            ["all"],
            ["all", "dri", "if:all:!has-input-device", "input"],
            "approved",
        ),
        (
            ["all", "!all"],
            ["all", "if:all:!has-input-device", "dri", "input", "!all"],
            None,
        ),
        (
            ["all", "if:all:false"],
            ["all", "if:all:!has-input-device", "dri", "input", "if:all:false"],
            None,
        ),
        (
            ["all"],
            ["all", "if:all:!has-input-device", "dri", "input", "kvm"],
            None,
        ),
    ],
)
def test_grouped_input_transition_requires_existing_all(before, after, expected):
    grouped = rule(
        9,
        "approved",
        'devices.group([], ["if:all:!has-input-device", "dri", "input"], ["all"])',
    )
    differences = [change(["Context", "devices"], before, after)]
    assert verdict_of(differences, [grouped]) == expected


DEVICES_ALL = 'devices.group([], ["all", "if:all:!has-input-device"], ["dri", "input"])'
FLATPAK = rule(10, "approved", 'required_flatpak.revoke("1.16.0")')


def test_combined_assessment_approves_device_delta_and_flatpak_removal():
    grouped = rule(9, "approved", DEVICES_ALL)
    differences = [
        change(
            ["Context", "devices"],
            ["dri", "input"],
            ["all", "if:all:!has-input-device", "dri", "input"],
        ),
        change(
            ["Application", "required-flatpak"],
            ["1.14", "1.16.0"],
            ["1.14"],
        ),
    ]
    verdict = evaluate(differences, [grouped, FLATPAK], APP)
    assert verdict is not None
    assert verdict.decision == "approved"
    assert [item["id"] for item in verdict.rules] == [9, 10]
    assert evaluate(differences, [grouped], APP) is None
    assert evaluate(differences, [FLATPAK], APP) is None
    combined = rule(11, "approved", f"{DEVICES_ALL} + {FLATPAK.expression}")
    assert verdict_of(differences, [combined]) == "approved"


@pytest.mark.parametrize(
    ("before", "after"),
    [
        (["1.14", "1.15.0"], ["1.14"]),
        (["1.14", "1.16.0"], ["1.16.0"]),
        (["1.14"], ["1.14", "1.16.0"]),
    ],
)
def test_flatpak_rule_does_not_cover_other_versions(before, after):
    differences = [change(["Application", "required-flatpak"], before, after)]
    assert evaluate(differences, [FLATPAK], APP) is None


@pytest.mark.parametrize("before", [["dri"], ["input"]])
def test_device_delta_requires_dri_and_input_unchanged(before):
    grouped = rule(9, "approved", DEVICES_ALL)
    after = ["all", "if:all:!has-input-device", "dri", "input"]
    differences = [change(["Context", "devices"], before, after)]
    assert evaluate(differences, [grouped], APP) is None


@pytest.mark.parametrize(
    "differences",
    [
        [
            change(
                ["Context", "sockets"],
                ["x11", "wayland"],
                ["wayland", "pulseaudio", "x11"],
            )
        ],
        [
            change(
                ["Context", "devices"],
                ["all", "if:all:!has-input-device"],
                ["if:all:!has-input-device", "all"],
            ),
            change(["Context", "sockets"], [], ["pulseaudio"]),
        ],
    ],
)
def test_reordering_does_not_block_covered_grants(differences):
    assert verdict_of(differences, RULES) == "approved"


MOVE_CONFIG = rule(4, "approved", 'filesystems.move("~/.config/", "xdg-config/")')


@pytest.mark.parametrize(
    ("before", "after", "approved"),
    [
        (["~/.config/foo"], ["xdg-config/foo"], True),
        (
            ["home", "~/.config/bar", "~/.config/foo:ro"],
            ["home", "xdg-config/bar", "xdg-config/foo:ro"],
            True,
        ),
        (["~/.config/foo"], ["xdg-config/foo:ro"], False),
        (["~/.config/foo"], ["xdg-config/foo", "xdg-config/bar"], False),
        (["xdg-config/foo"], ["~/.config/foo"], False),
        (["~/.config"], ["xdg-config"], False),
        (["~/.cache/foo"], ["xdg-cache/foo"], False),
    ],
)
def test_prefix_transition_covers_moved_entries(before, after, approved):
    differences = [change(["Context", "filesystems"], before, after)]
    assert evaluate(differences, [], APP) is None
    verdict = evaluate(differences, [MOVE_CONFIG], APP)
    assert (verdict is not None) == approved
    if approved:
        assert [item["id"] for item in verdict.rules] == [4]


def test_prefix_transition_composes_with_other_rules():
    differences = [
        change(["Context", "filesystems"], ["~/.config/foo"], ["xdg-config/foo"]),
        change(["Context", "sockets"], [], ["pulseaudio"]),
    ]
    verdict = evaluate(differences, [*RULES, MOVE_CONFIG], APP)
    assert [item["id"] for item in verdict.rules] == [4, 3]
    assert evaluate(differences, [MOVE_CONFIG], APP) is None


def test_conditions_on_the_app_id():
    kde = rule(
        5,
        "approved",
        'app_id.startsWith("org.kde.") ? '
        'filesystems.grant("xdg-config/kdeglobals:ro") : []',
    )
    differences = [change(["Context", "filesystems"], [], ["xdg-config/kdeglobals:ro"])]
    assert verdict_of(differences, [kde], "org.kde.Kate") == "approved"
    assert evaluate(differences, [kde], APP) is None


def test_failing_rule_never_decides_alone():
    broken = rule(
        5,
        "rejected",
        f'app_id == "{APP}" ? filesystems.grant(1) : filesystems.grant("x")',
    )
    check(broken.expression)
    differences = [change(["Context", "sockets"], [], ["pulseaudio"])]
    assert verdict_of(differences, [broken, RULES[2]]) == "approved"
    differences.append(change(["Context", "filesystems"], [], ["home"]))
    approve_home = rule(6, "approved", 'filesystems.grant("home")')
    assert evaluate(differences, [broken, RULES[2], approve_home], APP) is None
    reject_home = rule(7, "rejected", 'filesystems.grant("home")')
    assert verdict_of(differences, [broken, reject_home]) == "rejected"


@pytest.mark.parametrize(
    "expression",
    [
        'filesystems.grant("home"',
        'filesystems.grnt("home")',
        'filesytems.grant("home")',
        'filesystems.grant("home", "x")',
        "grant(filesystems)",
        "filesystems.grant(1)",
        'filesystems.grant("home:rw")',
        'filesystems.move("~/.config", "xdg-config/")',
        'session.upgrade("org.example.Name", "write")',
        'session.upgrade("org.example.Name=talk", "talk")',
        'sockets.upgrade("x11", "talk")',
        'session.grant("org.example.Name")',
        "true",
    ],
)
def test_check_rejects_invalid_rules(expression):
    with pytest.raises(ValueError):
        check(expression)


@pytest.mark.parametrize(
    "expression",
    [
        'grant(filesystems, "home")',
        'session.change("org.example.Name", null, "talk")',
        'size(app_id) > 0 ? sockets.grant("x11") : []',
        '["a", "b"].exists(item, item == app_id) ? sockets.grant("x11") : []',
    ],
)
def test_check_accepts_valid_rules(expression):
    check(expression)


def history_rule(fields, enabled=None):
    return models.PermissionRule(
        **{name: value for name, value in fields.items() if name != "enabled"},
        rationale=f"rule {fields['id']}",
        enabled=fields.get("enabled", True) if enabled is None else enabled,
    )


def outcome(verdict):
    return (
        None
        if verdict is None
        else [verdict.decision, [r["id"] for r in verdict.rules]]
    )


@pytest.mark.parametrize(
    "case", HISTORY["cases"], ids=lambda case: str(case["assessment_id"])
)
def test_recorded_assessments_keep_their_verdicts(case):
    differences = case["differences"]
    rules = [history_rule(fields) for fields in HISTORY["rules"]]
    assert outcome(evaluate(differences, rules, APP)) == case["all_rules"]
    single = {
        str(fields["id"]): result
        for fields in HISTORY["rules"]
        if (result := outcome(evaluate(differences, [history_rule(fields, True)], APP)))
    }
    assert single == case["single_rule"]
