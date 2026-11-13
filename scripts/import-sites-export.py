#!/usr/bin/env python3
"""Import a reviewed BARAFOR Sites export into an empty SQLite database."""

from __future__ import annotations

import argparse
import json
import sqlite3
from pathlib import Path


TABLE_ORDER = (
    "local_users",
    "beta_invites",
    "user_snapshots",
    "subscriptions",
    "shop_members",
    "access_audit_events",
    "access_grants",
    "product_qr_catalog",
    "receipt_qr_catalog",
    "shop_share_links",
    "transaction_events",
    "payment_transactions",
    "payment_webhook_events",
    "pilot_feedback",
    "oauth_accounts",
)

EPHEMERAL_TABLES = {
    "auth_rate_limits",
    "local_sessions",
    "oauth_login_states",
    "password_reset_codes",
}


def table_columns(connection: sqlite3.Connection, table: str) -> list[str]:
    return [str(row[1]) for row in connection.execute(f'PRAGMA table_info("{table}")')]


def validate_bundle(bundle: dict[str, object]) -> dict[str, list[dict[str, object]]]:
    tables = bundle.get("tables")
    if not isinstance(tables, dict):
        raise ValueError("Le bundle ne contient pas de tables.")

    unknown = set(tables) - set(TABLE_ORDER) - EPHEMERAL_TABLES
    if unknown:
        raise ValueError(f"Tables non autorisées: {sorted(unknown)}")
    leaked = set(tables) & EPHEMERAL_TABLES
    if leaked:
        raise ValueError(f"Données éphémères interdites dans l’import: {sorted(leaked)}")

    normalized: dict[str, list[dict[str, object]]] = {}
    for table in TABLE_ORDER:
        rows = tables.get(table, [])
        if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
            raise ValueError(f"Lignes invalides pour {table}.")
        normalized[table] = rows

    users = {str(row.get("id")) for row in normalized["local_users"]}
    if not users or "None" in users:
        raise ValueError("Identifiants utilisateurs invalides.")
    emails = [str(row.get("email", "")).strip().lower() for row in normalized["local_users"]]
    if any(not email or "@" not in email for email in emails) or len(emails) != len(set(emails)):
        raise ValueError("Adresses utilisateur invalides ou dupliquées.")

    for row in normalized["user_snapshots"]:
        if str(row.get("owner_id")) not in users:
            raise ValueError("Snapshot sans propriétaire connu.")
        json.loads(str(row.get("payload", "")))
    for row in normalized["shop_members"]:
        if str(row.get("shop_owner_id")) not in users or str(row.get("user_id")) not in users:
            raise ValueError("Sous-compte relié à un utilisateur inconnu.")
    for table in ("subscriptions", "product_qr_catalog", "receipt_qr_catalog", "shop_share_links"):
        for row in normalized[table]:
            if str(row.get("owner_id")) not in users:
                raise ValueError(f"{table}: propriétaire inconnu.")

    return normalized


def import_bundle(database: Path, bundle_path: Path) -> dict[str, object]:
    if not database.is_file():
        raise ValueError(f"Base SQLite absente: {database}")
    bundle = json.loads(bundle_path.read_text(encoding="utf-8"))
    tables = validate_bundle(bundle)

    connection = sqlite3.connect(database)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("BEGIN IMMEDIATE")
        counts: dict[str, int] = {}
        for table in TABLE_ORDER:
            rows = tables[table]
            columns = table_columns(connection, table)
            if not columns:
                if rows:
                    raise ValueError(f"Table cible absente: {table}")
                counts[table] = 0
                continue
            existing = int(connection.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0])
            if existing:
                raise ValueError(f"Import refusé: la table cible {table} contient déjà {existing} ligne(s).")
            for row in rows:
                row_columns = list(row)
                if not row_columns or any(column not in columns for column in row_columns):
                    raise ValueError(f"Colonnes incompatibles pour {table}.")
                placeholders = ",".join("?" for _ in row_columns)
                quoted = ",".join(f'"{column}"' for column in row_columns)
                connection.execute(
                    f'INSERT INTO "{table}" ({quoted}) VALUES ({placeholders})',
                    [row[column] for column in row_columns],
                )
            counts[table] = len(rows)

        foreign_key_errors = connection.execute("PRAGMA foreign_key_check").fetchall()
        if foreign_key_errors:
            raise ValueError("Le contrôle des références SQLite a échoué.")
        if connection.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise ValueError("Le contrôle d’intégrité SQLite a échoué.")
        connection.commit()
        return {
            "status": "ok",
            "source": bundle.get("source"),
            "counts": counts,
            "excluded_ephemeral": sorted(EPHEMERAL_TABLES),
        }
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--database", required=True, type=Path)
    parser.add_argument("--bundle", required=True, type=Path)
    args = parser.parse_args()
    print(json.dumps(import_bundle(args.database.resolve(), args.bundle.resolve()), ensure_ascii=False))


if __name__ == "__main__":
    main()
