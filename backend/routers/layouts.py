"""Server-side Layout Persistence Router (replaces local-only JSON hacks)."""
import datetime
import json
from pydantic import BaseModel
from fastapi import APIRouter, Depends
from ..auth import get_current_role
from ..db import get_db

router = APIRouter(prefix="/api/layouts", tags=["Saved Layouts"])


class LayoutSaveRequest(BaseModel):
    positions: dict[str, dict[str, float]]
    filter_state: dict | None = None


@router.get("/{layout_key}")
def get_layout(layout_key: str):
    conn = get_db()
    row = conn.execute("SELECT * FROM app_saved_layout WHERE layout_key = ?", (layout_key,)).fetchone()
    if not row:
        return {"found": False, "positions": {}}
    return {
        "found": True,
        "positions": json.loads(row["positions_json"]),
        "filter_state": json.loads(row["filter_json"]) if row["filter_json"] else None,
        "updated_at": row["updated_at"],
    }


@router.put("/{layout_key}")
def save_layout(layout_key: str, req: LayoutSaveRequest, role: str = Depends(get_current_role)):
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    conn = get_db()
    conn.execute(
        "INSERT OR REPLACE INTO app_saved_layout (layout_key, owner_role, positions_json, filter_json, updated_at) VALUES (?,?,?,?,?)",
        (layout_key, role, json.dumps(req.positions), json.dumps(req.filter_state) if req.filter_state else None, now),
    )
    conn.commit()
    return {"saved": True, "layout_key": layout_key, "count": len(req.positions), "updated_at": now}
