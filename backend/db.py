"""Database connection helper (SQLite WAL for POC; 1:1 swappable to psycopg/PostgreSQL)."""
import os
import sqlite3
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = ROOT / "data" / "pager_kg.db"

_local = threading.local()


def get_db_path() -> Path:
    return Path(os.environ.get("PAGER_DB_PATH", str(DEFAULT_DB_PATH)))


def reset_db_connection() -> None:
    conn = getattr(_local, "conn", None)
    if conn is not None:
        conn.close()
        _local.conn = None
        _local.path = None


def get_db() -> sqlite3.Connection:
    target = str(get_db_path())
    conn = getattr(_local, "conn", None)
    if conn is None or getattr(_local, "path", None) != target:
        if conn is not None:
            conn.close()
        conn = sqlite3.connect(target, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA cache_size = -64000;")
        _local.conn = conn
        _local.path = target
    return conn
