"""Role-gated v7 Explorer renderer for Private Workspaces (100% presentation & feature parity).

Cloud-portable: checks PAGER_V7_DIR (default /app/data/v7 in Docker) first,
then falls back to local development paths on macOS.
"""
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
V7_DIR = Path(os.environ.get("PAGER_V7_DIR", str(ROOT / "data" / "v7")))
Z_ROOT = Path("/Users/zeruzhang/Documents/zhou2_latest_20260929")


def _resolve(rel_v7: str, fallback_rel: str) -> Path:
    p = V7_DIR / rel_v7
    if p.exists():
        return p
    return Z_ROOT / fallback_rel


def get_data_path(workspace_id: str) -> Path | None:
    if workspace_id == "amin_brain":
        return _resolve("brain_data_v3.json", "bio3/armin_brain/2026-11-27_explorer_v7/cache/data_v3.json")
    if workspace_id == "inkt":
        return _resolve("inkt_data_v6.json", "bio3/iNKT_by_date/2026-11-30/explorer_v7/cache/data_v6.json")
    return None


DATA_PATHS = {
    "amin_brain": get_data_path("amin_brain"),
    "inkt": get_data_path("inkt"),
}

_HTML_CACHE: dict[str, str] = {}


def _wrap_async_v7(html_text: str, workspace_id: str, title_label: str) -> str:
    m = re.search(r"(<script>)(.*?__DATA__.*?)(</script>)", html_text, re.S)
    assert m, f"Missing __DATA__ script in {workspace_id}"
    body = m.group(2)
    mv = re.search(r"(const|let|var)\s+([A-Za-z0-9_$]+)\s*=\s*__DATA__\s*;", body)
    assert mv, f"Missing var assignment for __DATA__ in {workspace_id}"
    var_name = mv.group(2)
    patched_body = body.replace(mv.group(0), f"const {var_name} = __FETCHED_DATA__;", 1)

    wrapped = f"""<script>
(async function(){{
  const _params = new URLSearchParams(window.location.search);
  const _role = _params.get('role') || 'yue_admin';
  const _t0 = performance.now();
  const _res = await fetch('/api/workspaces/{workspace_id}/v7-data', {{ headers: {{ 'X-Role': _role }} }});
  if (!_res.ok) {{
    document.body.innerHTML = '<div style="padding:32px;font-family:sans-serif;color:#b91c1c;"><h2>Access Denied (' + _res.status + ')</h2><p>Role <b>' + _role + '</b> cannot access workspace <b>{workspace_id}</b>.</p></div>';
    return;
  }}
  const __FETCHED_DATA__ = await _res.json();
  const _ms = Math.round(performance.now() - _t0);
  if (window.parent !== window) {{
    window.parent.postMessage({{ type: 'telemetry', text: {title_label!r} + ' (100% v7) loaded in ' + _ms + 'ms' }}, '*');
  }}
{patched_body}

  const _gnUpper = new Map();
  if (Array.isArray(__FETCHED_DATA__.GN)) {{
    __FETCHED_DATA__.GN.forEach((g, idx) => _gnUpper.set(String(g).toUpperCase(), idx));
  }}
  window.addEventListener('message', (ev) => {{
    const msg = ev.data;
    if (!msg) return;
    if (msg.type === 'focusTerm' && typeof msg.termIdx === 'number') {{
      if (typeof hlClearAll === 'function') hlClearAll();
      if (typeof hlApply === 'function') {{
        hlApply([{{ t: 'term', i: msg.termIdx }}], false);
        if (typeof hlFit === 'function') try {{ hlFit(); }} catch(_){{}}
      }}
    }} else if (msg.type === 'highlightGenes' && Array.isArray(msg.genes)) {{
      const items = [];
      for (const s of msg.genes) {{
        const gi = _gnUpper.get(String(s).toUpperCase());
        if (gi !== undefined) items.push({{ t: 'gene', g: gi }});
        if (items.length >= 25) break;
      }}
      if (typeof hlClearAll === 'function') hlClearAll();
      if (items.length && typeof hlApply === 'function') {{
        hlApply(items, false);
        if (typeof hlFit === 'function') try {{ hlFit(); }} catch(_){{}}
      }}
    }}
  }});

  const _side = document.getElementById('side');
  if (_side) {{
    let _busy = false;
    const _inject = () => {{
      if (_busy || _side.querySelector('#ref-lookup-bar')) return;
      const chips = [..._side.querySelectorAll('.chip')].map(el => el.textContent.trim()).filter(s => /^[A-Za-z0-9_-]{{2,20}}$/.test(s));
      const h = _side.querySelector('h2, h3, b');
      const lbl = h ? h.textContent.trim().slice(0, 56) : {title_label!r};
      const uniq = [...new Set(chips)].slice(0, 80);
      if (!uniq.length) return;
      _busy = true;
      const bar = document.createElement('div');
      bar.id = 'ref-lookup-bar';
      bar.style.cssText = 'background:#f0f9fa;border:1px solid #99d5dc;border-radius:6px;padding:6px 8px;margin:0 0 8px 0;font-size:11.5px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;';
      bar.innerHTML = '<span style="color:#137d8a;font-weight:700;">Public Reference (' + uniq.length + 'g):</span>'
        + '<button id="btn-ref-lookup" style="background:#137d8a;color:#fff;border:none;border-radius:4px;padding:3px 8px;font-size:11px;font-weight:600;cursor:pointer;">Lookup in GOLDEN-GNN + PAGER3 ↗</button>'
        + '<a href="https://discovery.informatics.uab.edu/PAGER/index.php/search/basic/' + encodeURIComponent(lbl) + '" target="_blank" style="background:#f5f3ff;color:#6d28d9;border:1px solid #c4b5fd;border-radius:4px;padding:2px 7px;font-size:11px;font-weight:600;text-decoration:none;">PAGER3 ↗</a>';
      _side.insertBefore(bar, _side.firstChild);
      bar.querySelector('#btn-ref-lookup').onclick = () => {{
        window.parent.postMessage({{ type: 'lookupReference', genes: uniq, label: {title_label!r} + ' · ' + lbl }}, '*');
      }};
      _busy = false;
    }};
    new MutationObserver(_inject).observe(_side, {{ childList: true }});
  }}
  if (window.parent !== window) {{
    window.parent.postMessage({{ type: 'v7Ready', workspace_id: {workspace_id!r} }}, '*');
  }}
}})();
</script>"""
    return html_text[:m.start()] + wrapped + html_text[m.end():]


def get_v7_app_html(workspace_id: str) -> str | None:
    if workspace_id in _HTML_CACHE:
        return _HTML_CACHE[workspace_id]

    brain_tpl_path = _resolve("brain_template_v7.html", "bio3/armin_brain/2026-11-27_explorer_v7/code/template_v7.html")
    if workspace_id == "amin_brain" and brain_tpl_path.exists():
        html_out = _wrap_async_v7(brain_tpl_path.read_text(encoding="utf-8"), "amin_brain", "AMIN Brain v7")
        _HTML_CACHE[workspace_id] = html_out
        return html_out

    inkt_tpl_path = _resolve("inkt_template_v7.html", "bio3/iNKT_by_date/2026-11-30/explorer_v7/code/template_v7.html")
    inkt_v5_path = _resolve("inkt_template_v5.html", "bio3/iNKT_by_date/2026-11-04/explorer_v5/code/template_v5.html")
    if workspace_id == "inkt" and inkt_tpl_path.exists() and brain_tpl_path.exists() and inkt_v5_path.exists():
        brain = brain_tpl_path.read_text(encoding="utf-8")
        v5 = inkt_v5_path.read_text(encoding="utf-8")
        css = re.search(r"<style>\n(.*?)</style>", brain, re.S).group(1)
        key = [l for l in v5.split("\n") if l.startswith('<div id="key">')][0]
        extra = (
            '<span class="sep"></span><span class="t">Pair status</span>'
            + "".join(
                f'<span class="cat c{j}">{n}</span> '
                for j, n in enumerate(["both ends changed", "regulator only", "target only", "neither end changed"])
            )
            + '<span class="it"><span class="chip nm">gene</span>dashed = not measured</span>'
        )
        tail = '</div><button id="keyBtn" type="button">hide key</button></div>'
        key = key[: -len(tail)] + extra + tail
        key = key.replace("within-group r-type", "other r-type (not cross-group)")
        keyjs = """// ---------- key (legend bar) show / hide
(function(){const k=$('key'),b=$('keyBtn');let off=false;try{off=localStorage.getItem('inktKeyOff')=='1';}catch(e){}
const ap=()=>{k.classList.toggle('off',off);b.textContent=off?'show key':'hide key';if(window.net)try{net.redraw();}catch(e){}};
b.onclick=()=>{off=!off;try{localStorage.setItem('inktKeyOff',off?'1':'0');}catch(e){}ap();};ap();})();"""
        tpl = inkt_tpl_path.read_text(encoding="utf-8")
        assembled = tpl.replace("__CSS__", css).replace("__KEYHTML__", key).replace("__KEYJS__", keyjs)
        assembled = assembled.replace("iNKT Super-PAG Explorer v7", "iNKT Super-PAG Explorer v8")
        # Enhance iNKT v8 term sidebar: show actual enriched DEG hit genes (not only curated key genes)
        # and explain hollow non-significant anchors (e.g. KEGG Th17 diff) with their individual DEGs.
        old_refresh = "function refreshPanel(){if(!CUR)return;if(CUR[0]=='e')panelEdge(CUR[1]);else if(CUR[0]=='g')panelGene(CUR[1]);}"
        new_refresh = "function refreshPanel(){if(!CUR)return;if(CUR[0]=='e')panelEdge(CUR[1]);else if(CUR[0]=='g')panelGene(CUR[1]);else if(CUR[0]=='t')panelTerm(CUR[1]);}"
        if old_refresh in assembled:
            assembled = assembled.replace(old_refresh, new_refresh, 1)

        old_panel_term_hdr = "function panelTerm(i){CUR=null;const n=N[i];const {out,inn}=edgesOf(i);"
        new_panel_term_hdr = (
            "function panelTerm(i){CUR=['t',i];const n=N[i];const {out,inn}=edgesOf(i);"
            "const _cmpSel=S.cmp=='all'?'any20':S.cmp;"
            "const _hits=[...hitSet(n)].sort((a,b)=>D.GN[a].localeCompare(D.GN[b]));"
            "const _allDegs=n.genes.filter(g=>gcode(g,_cmpSel)!==0).sort((a,b)=>D.GN[a].localeCompare(D.GN[b]));"
            "const _degLabel=n.cls=='none'"
            "?`Individual DEGs in term (${_allDegs.length})<br><span class=\"mut\">(ORA q&gt;0.05 in all 20 comparisons)</span>`"
            ":`Enriched DEG hits (${_hits.length}${_allDegs.length>_hits.length?' / '+_allDegs.length+' DEGs':''})<br><span class=\"mut\">(${S.cmp=='all'?'across sig. comparisons':esc(ulab(+S.cmp))})</span>`;"
            "const _degList=n.cls=='none'?_allDegs:(_hits.length?_hits:_allDegs);"
            "const _degHtml=_degList.length"
            "?`<div class=\"scroll\" style=\"max-height:130px\">${_degList.map(g=>chip(g)).join('')}</div>`"
            ":'<span class=\"mut\">no DEGs in the selected comparison</span>';"
        )
        if old_panel_term_hdr in assembled:
            assembled = assembled.replace(old_panel_term_hdr, new_panel_term_hdr, 1)

        old_kg_row = "<tr><td>Key genes in this term</td><td>${kgs.length?kgs.map(g=>`<span class=\"mut\">${D.KG[D.GN[g]].c}:</span>`+chip(g)).join(' '):'<span class=\"mut\">none of the listed key genes</span>'}</td></tr>"
        new_kg_row = (
            "<tr><td>${_degLabel}</td><td>${_degHtml}</td></tr>"
            "<tr><td>Curated key genes<br><span class=\"mut\">(MAPK/IL-17/AP-1 subset)</span></td>"
            "<td>${kgs.length?kgs.map(g=>`<span class=\"mut\">${D.KG[D.GN[g]].c}:</span>`+chip(g)).join(' '):'<span class=\"mut\">none in curated MAPK/IL-17/AP-1 subset (see Enriched DEG hits above)</span>'}</td></tr>"
        )
        if old_kg_row in assembled:
            assembled = assembled.replace(old_kg_row, new_kg_row, 1)

        html_out = _wrap_async_v7(assembled, "inkt", "iNKT v7")
        _HTML_CACHE[workspace_id] = html_out
        return html_out

    return None
