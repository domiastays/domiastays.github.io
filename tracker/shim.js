/* Domia standalone storage: gives the tracker and form pages the same small "claude.use(db/assets/downloads)" API
   they were written for, backed by the team's Google Sheet (Apps Script web app in config.js).
   Writes that fail for lack of signal wait in this device's outbox and are sent when the connection returns. */
(() => {
  const CFG = window.DOMIA_CFG || {};
  try { const sp = new URL(location.href).searchParams.get("s"); if (sp) localStorage.setItem("domia-script", sp); const sv = localStorage.getItem("domia-script"); if (sv) CFG.url = "https://script.google.com/macros/s/" + sv + "/exec" } catch (e) { }
  const LSK = "domia-key", CK = "domia-cache:", OB = "domia-outbox";
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v) } catch (e) { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } } };
  // key comes once in the shared link (?k=...), then stays on this device
  const u = new URL(location.href), qk = u.searchParams.get("k");
  if (qk) ls.set(LSK, qk); // left in the address so "Add to Home Screen" keeps it (the home-screen app has its own storage)
  const key = () => ls.get(LSK, "");
  // links between the pages drop ?k=&s=; put them back so "Add to Home Screen" from any page opens connected
  try { const sv = localStorage.getItem("domia-script"); if (!qk && key() && sv) { u.searchParams.set("k", key()); u.searchParams.set("s", sv); history.replaceState(history.state, "", u) } } catch (e) { }
  window.DOMIA_HAS_KEY = () => !!key() && !!CFG.url;
  window.BLOB = id => "https://drive.google.com/thumbnail?id=" + encodeURIComponent(id) + "&sz=w1600";

  async function api(op, body) {
    const r = await fetch(CFG.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ k: key(), op, ...body }) });
    const j = await r.json();
    if (j.error) { const e = new Error(j.error); e.code = j.error === "wrong key" ? "permission-denied" : "server"; throw e }
    return j;
  }
  const deep = o => JSON.parse(JSON.stringify(o));
  const merge = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) && a[k] && typeof a[k] === "object" && !Array.isArray(a[k])) merge(a[k], b[k]); else a[k] = deep(b[k]) } return a };

  // local cache: collection -> {id: data}
  const cache = c => ls.get(CK + c, null);
  const putCache = (c, m) => ls.set(CK + c, m);
  const applyLocal = (path, op, data) => { const [c, id] = path.split("/"); const m = cache(c) || {}; if (op === "delete") delete m[id]; else if (op === "set") m[id] = deep(data); else m[id] = merge(m[id] || {}, data); putCache(c, m) };

  // outbox
  let outbox = ls.get(OB, []), sending = false;
  window.DOMIA_PENDING = () => outbox.length;
  const badge = () => { let b = document.getElementById("domiaQ"); if (!b) { if (!document.body) return; b = document.createElement("div"); b.id = "domiaQ"; b.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:99;background:#a36a1f;color:#fff;font:13px system-ui;padding:6px 12px;border-radius:99px;display:none"; document.body.appendChild(b) } b.textContent = "⏳ " + outbox.length + " change(s) waiting for signal / modificări în așteptare / cambios pendientes"; b.style.display = outbox.length ? "block" : "none" };
  async function drain() {
    if (sending || !outbox.length) return badge(); sending = true;
    while (outbox.length) {
      const w = outbox[0];
      try { await api(w.op, { path: w.path, data: w.data }) }
      catch (e) { if (e.code) { outbox.shift(); ls.set(OB, outbox); continue } break } // server refused: drop; network: stop
      outbox.shift(); ls.set(OB, outbox); refresh(w.path.split("/")[0]);
    }
    sending = false; badge();
  }
  addEventListener("online", drain); setInterval(drain, 20000); addEventListener("load", badge);

  async function write(op, path, data) {
    applyLocal(path, op, data); notify(path.split("/")[0], true);
    if (outbox.length) { outbox.push({ op, path, data }); ls.set(OB, outbox); badge(); drain(); return }
    try { await api(op, { path, data }) }
    catch (e) { if (e.code) { refresh(path.split("/")[0]); throw e } outbox.push({ op, path, data }); ls.set(OB, outbox); badge(); return }
    refresh(path.split("/")[0]);
  }

  // listeners per collection; docs watch through their collection
  const subs = {}; // c -> [{fn, id?}]
  const snapDoc = (c, id, m, fromCache) => { const d = m && m[id]; return { id, exists: !!d, data: () => d ? deep(d) : undefined, metadata: { fromCache } } };
  function notify(c, fromCache) {
    const m = cache(c) || {};
    (subs[c] || []).forEach(s => {
      if (s.id) s.fn(snapDoc(c, s.id, m, fromCache));
      else { const docs = Object.keys(m).sort().map(id => snapDoc(c, id, m, fromCache)); s.fn({ docs, size: docs.length, empty: !docs.length, metadata: { fromCache } }) }
    });
  }
  const inflight = {};
  async function refresh(c) {
    if (inflight[c]) return inflight[c];
    return inflight[c] = (async () => {
      try { const j = await api("list", { c }); const m = {}; j.docs.forEach(d => m[d.id] = d.data); outbox.filter(w => w.path.startsWith(c + "/")).forEach(w => { const id = w.path.split("/")[1]; if (w.op === "delete") delete m[id]; else if (w.op === "set") m[id] = deep(w.data); else m[id] = merge(m[id] || {}, w.data) }); putCache(c, m); notify(c, false) }
      catch (e) { (subs[c] || []).forEach(s => s.err && e.code && s.err(e)) }
      finally { inflight[c] = null }
    })();
  }
  setInterval(() => { if (document.visibilityState === "visible") Object.keys(subs).forEach(refresh) }, 20000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") Object.keys(subs).forEach(refresh) });

  function listen(c, s) { (subs[c] = subs[c] || []).push(s); if (cache(c)) setTimeout(() => notify(c, true)); refresh(c); return () => { subs[c] = subs[c].filter(x => x !== s) } }
  const db = {
    doc(path) {
      const [c, id] = path.split("/");
      return {
        async get() { try { await refresh(c) } catch (e) { } return snapDoc(c, id, cache(c), false) },
        set: data => write("set", path, data),
        update: data => write("update", path, data),
        delete: () => write("delete", path),
        onSnapshot: (fn, err) => listen(c, { fn, err, id })
      }
    },
    collection: c => ({ onSnapshot: (fn, err) => listen(c, { fn, err }) })
  };

  const assets = {
    upload: blob => new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = async () => { try { const j = await api("upload", { name: blob.name || "photo", mime: blob.type, b64: String(fr.result).split(",")[1] }); res(j) } catch (e) { rej(e) } };
      fr.onerror = rej; fr.readAsDataURL(blob);
    }),
    delete: id => api("trash", { id })
  };
  const downloads = {
    async save({ filename, data }) { const a = document.createElement("a"); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: "text/plain" })); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
  };
  // no key on this device: ask for it once
  if (!key()) addEventListener("DOMContentLoaded", () => {
    const f = document.createElement("form"); f.style.cssText = "position:fixed;inset:auto 0 0 0;z-index:100;background:#B08547;color:#0F2740;padding:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;font:15px system-ui";
    f.innerHTML = '<b style="flex:1 1 100%">Team key / Cheia echipei / Clave del equipo</b><input name="k" autocomplete="off" style="flex:1 1 200px;min-height:44px;font-size:16px;padding:6px 10px;border-radius:8px;border:0"><button style="min-height:44px;padding:0 18px;border-radius:8px;border:0;background:#0F2740;color:#FDEED3;font-weight:700">OK</button>';
    f.addEventListener("submit", e => { e.preventDefault(); const v = f.k.value.trim(); if (v) { ls.set(LSK, v); location.reload() } });
    document.body.appendChild(f);
  });
  window.claude = { use: async n => !window.DOMIA_HAS_KEY() ? null : n === "db" ? db : n === "assets" ? assets : n === "downloads" ? downloads : null };
})();
