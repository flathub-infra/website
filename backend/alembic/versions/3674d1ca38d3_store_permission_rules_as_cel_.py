"""store permission rules as cel expressions

Revision ID: 3674d1ca38d3
Revises: db7c8c6bdd3c
Create Date: 2026-11-30 08:50:11.160540

"""
import ast
import json

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision = '3674d1ca38d3'
down_revision = 'db7c8c6bdd3c'
branch_labels = None
depends_on = None

LISTS = {
    ("Context", "filesystems"): "filesystems",
    ("Context", "sockets"): "sockets",
    ("Context", "devices"): "devices",
    ("Context", "shared"): "shared",
    ("Context", "features"): "features",
    ("Context", "persistent"): "persistent",
    ("Application", "required-flatpak"): "required_flatpak",
    ("USB Devices", "enumerable"): "usb_enumerable",
    ("USB Devices", "hidden"): "usb_hidden",
}
BUSES = {"Session Bus Policy": "session", "System Bus Policy": "system"}
OLD_COLUMNS = (
    "permission_group",
    "key",
    "match_type",
    "before",
    "value",
    "removed",
    "added",
    "required",
)


def _literal(value):
    return "null" if value is None else json.dumps(value)


def _expression(rule):
    match_type = rule.get("match_type") or "destination"
    before, value = rule.get("before"), rule.get("value")
    group, key = rule["permission_group"], rule["key"]
    if group in BUSES:
        target = BUSES[group]
        name = json.dumps(key).replace("$APPID", '" + app_id + "')
        if match_type == "destination":
            return f"{target}.upgrade({name}, {_literal(value)})"
        if value is None:
            return f"{target}.revoke({name}, {_literal(before)})"
        return f"{target}.change({name}, {_literal(before)}, {_literal(value)})"
    target = LISTS[(group, key)]
    if match_type == "grouped-delta":
        return (
            f"{target}.group({_literal(rule['removed'])}, "
            f"{_literal(rule['added'])}, {_literal(rule.get('required') or [])})"
        )
    if match_type == "destination" or before is None:
        return f"{target}.grant({_literal(value)})"
    if value is None:
        return f"{target}.revoke({_literal(before)})"
    if target == "filesystems" and before.endswith("/*") and value.endswith("/*"):
        return f"{target}.move({_literal(before[:-1])}, {_literal(value[:-1])})"
    return f"{target}.replace({_literal(before)}, {_literal(value)})"


def _argument(node):
    if isinstance(node, ast.Constant):
        return node.value
    if isinstance(node, ast.Name) and node.id in ("null", "app_id"):
        return None if node.id == "null" else "$APPID"
    if isinstance(node, ast.List):
        return [_argument(item) for item in node.elts]
    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
        return _argument(node.left) + _argument(node.right)
    raise ValueError(ast.unparse(node))


def _fields(rule):
    try:
        call = ast.parse(rule["expression"], mode="eval").body
        target, verb = call.func.value.id, call.func.attr
        arguments = [_argument(item) for item in call.args]
    except (AttributeError, SyntaxError, ValueError) as exc:
        raise RuntimeError(
            f"Cannot downgrade permission rule {rule['id']}: {rule['expression']}"
        ) from exc
    fields = {"before": None, "value": None, "removed": None, "added": None}
    fields |= {"match_type": "transition", "required": []}
    buses = {name: group for group, name in BUSES.items()}
    lists = {name: path for path, name in LISTS.items()}
    if target in buses:
        fields |= {"permission_group": buses[target], "key": arguments[0]}
        levels = arguments[1:]
        if verb == "upgrade":
            fields |= {"match_type": "destination", "value": levels[0]}
        elif verb == "revoke":
            fields["before"] = levels[0]
        else:
            fields["before"], fields["value"] = levels
    else:
        group, key = lists[target]
        fields |= {"permission_group": group, "key": key}
        if verb == "grant":
            fields["value"] = arguments[0]
            if group != "Application":
                fields["match_type"] = "destination"
        elif verb == "revoke":
            fields["before"] = arguments[0]
        elif verb == "move":
            fields["before"], fields["value"] = (item + "*" for item in arguments)
        elif verb == "group":
            fields["match_type"] = "grouped-delta"
            fields["removed"], fields["added"], fields["required"] = arguments
        else:
            fields["before"], fields["value"] = arguments
    return fields


def _rewrite_history(convert):
    connection = op.get_bind()
    for decision_id, rules in connection.execute(
        sa.text("SELECT id, rules FROM permissiondecision WHERE rules IS NOT NULL")
    ):
        connection.execute(
            sa.text("UPDATE permissiondecision SET rules = :rules WHERE id = :id"),
            {"id": decision_id, "rules": json.dumps([convert(rule) for rule in rules])},
        )


def upgrade():
    connection = op.get_bind()
    op.add_column("permissionrule", sa.Column("expression", sa.String()))
    for rule in connection.execute(sa.text("SELECT * FROM permissionrule")).mappings():
        connection.execute(
            sa.text("UPDATE permissionrule SET expression = :expression WHERE id = :id"),
            {"id": rule["id"], "expression": _expression(rule)},
        )
    _rewrite_history(
        lambda rule: {
            "id": rule["id"],
            "decision": rule["decision"],
            "expression": _expression(rule),
        }
    )
    for name in ("addition", "removal", "replacement", "grouped_delta"):
        op.drop_index(f"permissionrule_{name}_unique", table_name="permissionrule")
    for name in ("match_type", "required", "bus_policy", "group", "nonempty"):
        op.drop_constraint(f"permissionrule_{name}", "permissionrule", type_="check")
    for name in OLD_COLUMNS:
        op.drop_column("permissionrule", name)
    op.execute("DROP FUNCTION permissionrule_valid_delta(jsonb, jsonb)")
    op.execute("DROP FUNCTION permissionrule_valid_required(jsonb, jsonb, jsonb)")
    op.alter_column("permissionrule", "expression", nullable=False)
    op.create_unique_constraint(
        "permissionrule_expression_key", "permissionrule", ["expression"]
    )
    op.create_check_constraint(
        "permissionrule_nonempty",
        "permissionrule",
        "btrim(expression) <> '' AND btrim(rationale) <> ''",
    )


def downgrade():
    connection = op.get_bind()
    op.drop_constraint("permissionrule_nonempty", "permissionrule", type_="check")
    op.drop_constraint(
        "permissionrule_expression_key", "permissionrule", type_="unique"
    )
    for name in ("permission_group", "key", "match_type", "before", "value"):
        op.add_column("permissionrule", sa.Column(name, sa.String()))
    for name in ("removed", "added", "required"):
        op.add_column(
            "permissionrule",
            sa.Column(name, postgresql.JSONB(none_as_null=True)),
        )
    for rule in connection.execute(
        sa.text("SELECT id, expression FROM permissionrule")
    ).mappings():
        fields = _fields(rule)
        connection.execute(
            sa.text(
                "UPDATE permissionrule SET permission_group = :permission_group, "
                "key = :key, match_type = :match_type, before = :before, "
                "value = :value, removed = :removed, added = :added, "
                "required = :required WHERE id = :id"
            ),
            {
                "id": rule["id"],
                **fields,
                **{
                    name: None if fields[name] is None else json.dumps(fields[name])
                    for name in ("removed", "added", "required")
                },
            },
        )
    _rewrite_history(
        lambda rule: {"id": rule["id"], "decision": rule["decision"]}
        | _fields(rule)
    )
    op.drop_column("permissionrule", "expression")
    for name in ("permission_group", "key"):
        op.alter_column("permissionrule", name, nullable=False)
    op.alter_column(
        "permissionrule", "match_type", nullable=False, server_default="destination"
    )
    op.alter_column(
        "permissionrule", "required", nullable=False, server_default="[]"
    )
    op.execute(
        """
        CREATE FUNCTION permissionrule_valid_delta(removed jsonb, added jsonb)
        RETURNS boolean
        LANGUAGE sql IMMUTABLE
        AS $$
            SELECT CASE
                WHEN removed IS NULL OR added IS NULL
                    OR jsonb_typeof(removed) <> 'array'
                    OR jsonb_typeof(added) <> 'array'
                THEN false
                ELSE jsonb_array_length(removed) + jsonb_array_length(added) > 0
                    AND NOT EXISTS (
                        SELECT 1 FROM jsonb_array_elements(removed || added) AS entries(value)
                        WHERE jsonb_typeof(value) <> 'string'
                            OR (value #>> '{}') !~ '[^[:space:]]'
                    )
                    AND (
                        SELECT count(*) = count(DISTINCT value)
                        FROM jsonb_array_elements(removed || added) AS entries(value)
                    )
            END
        $$;
        CREATE FUNCTION permissionrule_valid_required(required jsonb, removed jsonb, added jsonb)
        RETURNS boolean
        LANGUAGE sql IMMUTABLE
        AS $$
            SELECT CASE
                WHEN required IS NULL OR jsonb_typeof(required) <> 'array' THEN false
                ELSE NOT EXISTS (
                    SELECT 1 FROM jsonb_array_elements(required) AS entries(value)
                    WHERE jsonb_typeof(value) <> 'string'
                        OR (value #>> '{}') !~ '[^[:space:]]'
                )
                AND (
                    SELECT count(*) = count(DISTINCT value)
                    FROM jsonb_array_elements(required) AS entries(value)
                )
                AND NOT EXISTS (
                    SELECT 1 FROM jsonb_array_elements(required) AS entries(value)
                    WHERE coalesce(removed, '[]'::jsonb) @> jsonb_build_array(value)
                        OR coalesce(added, '[]'::jsonb) @> jsonb_build_array(value)
                )
            END
        $$
        """
    )
    op.create_check_constraint(
        "permissionrule_group",
        "permissionrule",
        "permission_group IN "
        "('Application', 'Context', 'Session Bus Policy', 'System Bus Policy', "
        "'USB Devices')",
    )
    op.create_check_constraint(
        "permissionrule_nonempty",
        "permissionrule",
        "btrim(key) <> '' AND btrim(rationale) <> '' "
        "AND (before IS NULL OR btrim(before) <> '') "
        "AND (value IS NULL OR btrim(value) <> '')",
    )
    op.create_check_constraint(
        "permissionrule_match_type",
        "permissionrule",
        "(permission_group <> 'Application' OR match_type = 'transition') "
        "AND ((match_type = 'destination' AND before IS NULL "
        "AND value IS NOT NULL AND removed IS NULL AND added IS NULL) "
        "OR (match_type = 'transition' AND num_nonnulls(before, value) > 0 "
        "AND before IS DISTINCT FROM value AND removed IS NULL AND added IS NULL) "
        "OR (match_type = 'grouped-delta' AND before IS NULL AND value IS NULL "
        "AND permissionrule_valid_delta(removed, added) "
        "AND (permission_group = 'USB Devices' OR (permission_group = 'Context' "
        "AND key IN ('shared', 'sockets', 'devices', 'features', 'filesystems', 'persistent')))))",
    )
    op.create_check_constraint(
        "permissionrule_required",
        "permissionrule",
        "permissionrule_valid_required(required, removed, added) "
        "AND (match_type = 'grouped-delta' OR required = '[]'::jsonb)",
    )
    op.create_check_constraint(
        "permissionrule_bus_policy",
        "permissionrule",
        "permission_group NOT IN ('Session Bus Policy', 'System Bus Policy') "
        "OR ((before IS NULL OR before IN ('none', 'see', 'talk', 'own')) "
        "AND (value IS NULL OR value IN ('none', 'see', 'talk', 'own')))",
    )
    for name, columns, where in (
        (
            "addition",
            ["match_type", "permission_group", "key", "value"],
            "match_type <> 'grouped-delta' AND before IS NULL",
        ),
        (
            "removal",
            ["match_type", "permission_group", "key", "before"],
            "match_type <> 'grouped-delta' AND value IS NULL",
        ),
        (
            "replacement",
            ["match_type", "permission_group", "key", "before", "value"],
            "before IS NOT NULL AND value IS NOT NULL",
        ),
        (
            "grouped_delta",
            ["permission_group", "key", "removed", "added", "required"],
            "match_type = 'grouped-delta'",
        ),
    ):
        op.create_index(
            f"permissionrule_{name}_unique",
            "permissionrule",
            columns,
            unique=True,
            postgresql_where=sa.text(where),
        )
