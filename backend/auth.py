"""Role-based Workspace Access Control (simulates Cognito / Auburn SSO + PostgreSQL RLS).

Roles:
- yue_admin   : PI / Lab Admin — sees Public Reference + ALL Workspaces (iNKT + AMIN Brain)
- rob_inkt    : Rob Welner — sees Public Reference + iNKT workspace ONLY (403 on AMIN Brain)
- armin_brain : Armin — sees Public Reference + AMIN Brain workspace ONLY (403 on iNKT)
- public_guest: Public user — sees Public Reference (PAGER3 + GOLDEN-GNN) ONLY
"""
import json
from fastapi import Header, HTTPException
from .db import get_db

ROLES = {
    "yue_admin": {"id": "yue_admin", "label": "Yue / Admin (All Workspaces)", "is_admin": True},
    "rob_inkt": {"id": "rob_inkt", "label": "Rob Welner (iNKT only)", "is_admin": False},
    "armin_brain": {"id": "armin_brain", "label": "Armin (AMIN Brain only)", "is_admin": False},
    "public_guest": {"id": "public_guest", "label": "Public Guest (Reference only)", "is_admin": False},
}


def get_current_role(x_role: str = Header(default="yue_admin")) -> str:
    return x_role if x_role in ROLES else "public_guest"


def assert_workspace_access(workspace_id: str, role: str) -> dict:
    conn = get_db()
    row = conn.execute("SELECT * FROM ws_project WHERE workspace_id = ?", (workspace_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Workspace '{workspace_id}' not found")
    allowed = json.loads(row["allowed_roles_json"] or "[]")
    if role not in allowed:
        raise HTTPException(
            status_code=403,
            detail=f"Access denied: role '{role}' cannot access private workspace '{workspace_id}'",
        )
    d = dict(row)
    d["allowed_roles"] = allowed
    d["config"] = json.loads(d.pop("config_json") or "{}")
    return d
