#!/usr/bin/env python3
"""
init_volunteer_db.py

Connects to a remote PostgreSQL server and executes the SQL statements contained
in an SQL file (by default: init_volunteer_db.sql).

Notable features:
- Accepts the database password as a command-line argument (--password).
- Also supports reading the password from stdin (--password-stdin) for better
  security when desired.
- Handles psql meta-commands (lines starting with backslash) by ignoring them.
- Skips CREATE DATABASE statements by default; use --create-db to create the DB.
- Uses psycopg2. Install with: pip install psycopg2-binary

Security note:
- Passing the password on the command line (--password) can expose it via
  process listings on some systems. Prefer --password-stdin or environment
  variables if possible.
"""

import argparse
import getpass
import re
import sys
from typing import List

try:
    import psycopg2
    from psycopg2 import sql
    from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
except Exception:
    print("This script requires psycopg2. Install with: pip install psycopg2-binary")
    raise

SQL_FILENAME_DEFAULT = "init_volunteer_db.sql"


def read_sql_file(path: str) -> str:
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def strip_psql_meta_commands(sql_text: str) -> str:
    """
    Remove psql meta-commands (lines starting with backslash) because they are not
    valid SQL when executed via libpq/psycopg2.
    """
    lines = []
    for line in sql_text.splitlines():
        stripped = line.strip()
        if stripped.startswith("\\"):
            # skip psql meta-command lines like "\c volunteerdb"
            continue
        lines.append(line)
    return "\n".join(lines)


def extract_create_database_statements(sql_text: str) -> List[str]:
    """
    Find CREATE DATABASE ...; statements. Return the full statements (with trailing semicolon included).
    """
    pattern = re.compile(r"CREATE\s+DATABASE\s+[^;]+;", flags=re.IGNORECASE)
    matches = pattern.findall(sql_text)
    return matches


def remove_statements(sql_text: str, statements: List[str]) -> str:
    for stmt in statements:
        sql_text = sql_text.replace(stmt, "")
    return sql_text


def split_statements(sql_text: str) -> List[str]:
    """
    Simple splitter on semicolons. Assumes the SQL file does not include
    semicolons inside dollar-quoted functions or string literals. Suitable for
    typical schema files like the one provided.
    """
    parts = [part.strip() for part in sql_text.split(";")]
    return [p for p in parts if p]


def create_database_if_missing(admin_conn_params: dict, dbname: str):
    """
    Connect to an admin database (usually 'postgres') and create the target database
    if it does not already exist.
    """
    conn = None
    try:
        conn = psycopg2.connect(**admin_conn_params)
        conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
        cur = conn.cursor()
        cur.execute("SELECT 1 FROM pg_database WHERE datname = %s", (dbname,))
        exists = cur.fetchone() is not None
        if exists:
            print(f"Database '{dbname}' already exists — skipping CREATE DATABASE.")
        else:
            print(f"Creating database '{dbname}'...")
            cur.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(dbname)))
            print("Database created.")
        cur.close()
    finally:
        if conn:
            conn.close()


def execute_sql_statements(conn_params: dict, statements: List[str]):
    """
    Connect to the target database and execute each statement in order inside a transaction.
    """
    conn = None
    try:
        conn = psycopg2.connect(**conn_params)
        cur = conn.cursor()
        print(f"Connected to {conn_params.get('host')}:{conn_params.get('port')}/{conn_params.get('dbname')}")
        for idx, stmt in enumerate(statements, start=1):
            try:
                if not stmt.strip():
                    continue
                print(f"Executing statement {idx}/{len(statements)}...")
                cur.execute(stmt)
            except Exception as e:
                conn.rollback()
                print(f"Error executing statement {idx}: {e}")
                raise
        conn.commit()
        print("All statements executed and committed successfully.")
    finally:
        if conn:
            conn.close()


def main():
    parser = argparse.ArgumentParser(description="Run SQL file against remote PostgreSQL")
    parser.add_argument("--host", required=True, help="Database host")
    parser.add_argument("--port", default=5432, type=int, help="Database port")
    parser.add_argument("--user", required=True, help="Database user")
    parser.add_argument("--password", help="Database password (insecure: may be visible in process list)")
    parser.add_argument(
        "--password-stdin",
        action="store_true",
        help="Read database password from stdin (safer than --password). Provide the password on stdin and EOF."
    )
    parser.add_argument("--dbname", default="volunteerdb", help="Target database name")
    parser.add_argument("--sql-file", default=SQL_FILENAME_DEFAULT, help="SQL file to run")
    parser.add_argument("--create-db", action="store_true", help="Attempt to create the database if it does not exist")
    parser.add_argument("--admin-db", default="postgres", help="Admin DB to connect to when creating a database (default: postgres)")
    parser.add_argument("--sslmode", default="prefer", help="sslmode for psycopg2 connection (default: prefer)")

    args = parser.parse_args()

    # Determine password: priority --password, --password-stdin, prompt
    if args.password:
        password = args.password
    elif args.password_stdin:
        # Read from stdin until EOF, strip trailing newline
        try:
            password = sys.stdin.read().rstrip("\n")
            if not password:
                raise ValueError("No password provided on stdin.")
        except Exception as e:
            print("Failed to read password from stdin:", e)
            sys.exit(2)
    else:
        password = getpass.getpass(prompt="Database password: ")

    raw_sql = read_sql_file(args.sql_file)
    cleaned = strip_psql_meta_commands(raw_sql)

    create_db_stmts = extract_create_database_statements(cleaned)
    if create_db_stmts:
        print(f"Found {len(create_db_stmts)} CREATE DATABASE statement(s).")
    else:
        print("No CREATE DATABASE statements found.")

    if args.create_db and create_db_stmts:
        admin_conn_params = {
            "host": args.host,
            "port": args.port,
            "user": args.user,
            "password": password,
            "dbname": args.admin_db,
            "sslmode": args.sslmode,
        }
        match = re.search(r"CREATE\s+DATABASE\s+([A-Za-z0-9_]+)", create_db_stmts[0], flags=re.IGNORECASE)
        target_dbname = match.group(1) if match else args.dbname
        create_database_if_missing(admin_conn_params, target_dbname)
        target_dbname_to_use = target_dbname
    else:
        if create_db_stmts:
            print("Skipping CREATE DATABASE statements (use --create-db to enable).")
        target_dbname_to_use = args.dbname

    cleaned = remove_statements(cleaned, create_db_stmts)
    statements = split_statements(cleaned)

    if not statements:
        print("No SQL statements found to execute after preprocessing. Exiting.")
        sys.exit(0)

    conn_params = {
        "host": args.host,
        "port": args.port,
        "user": args.user,
        "password": password,
        "dbname": target_dbname_to_use,
        "sslmode": args.sslmode,
    }

    try:
        execute_sql_statements(conn_params, statements)
    except Exception as e:
        print("Execution failed:", e)
        sys.exit(1)


if __name__ == "__main__":
    main()