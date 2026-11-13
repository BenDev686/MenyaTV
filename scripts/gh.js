/* Outils GitHub partagés par les pages Publication (connexion) et Admin (tableau de bord) */
const GH = (() => {
  const KEY = "menya-admin";
  const guess = location.hostname.endsWith(".github.io") ? { owner: location.hostname.split(".")[0], repo: location.pathname.split("/")[1] || "" } : {};
  let stored = {}; try { stored = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { }
  const cfg = { branch: "main", ...guess, ...stored };
  const tok = () => localStorage.getItem(KEY + "-t") || sessionStorage.getItem(KEY + "-t") || "";
  const H = () => ({ Accept: "application/vnd.github+json", Authorization: "Bearer " + tok(), "Content-Type": "application/json" });
  const saveCfg = o => { Object.assign(cfg, o); localStorage.setItem(KEY, JSON.stringify({ owner: cfg.owner, repo: cfg.repo, branch: cfg.branch })); };
  const setToken = (t, remember) => { localStorage.removeItem(KEY + "-t"); sessionStorage.removeItem(KEY + "-t"); (remember ? localStorage : sessionStorage).setItem(KEY + "-t", t); };
  const remembered = () => !!localStorage.getItem(KEY + "-t");
  const logout = () => { localStorage.removeItem(KEY + "-t"); sessionStorage.removeItem(KEY + "-t"); };
  const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const api = (path, opt = {}) => fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${path}`, { ...opt, headers: H() });
  const b64 = s => { const b = new TextEncoder().encode(s); let o = ""; for (let i = 0; i < b.length; i += 8192) o += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(o); };
  const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), c => c.charCodeAt(0)));
  const explain = r => r.status === 401 ? "Session expirée : reconnectez-vous."
    : r.status === 403 || r.status === 404 ? "Accès refusé : ce compte n'a pas le droit d'écrire sur le site."
    : r.status === 409 || r.status === 422 ? "Un autre changement vient d'avoir lieu : réessayez." : "Erreur GitHub (" + r.status + ").";
  const readJson = async () => {
    const r = await api("actualites.json?ref=" + encodeURIComponent(cfg.branch));
    if (r.status === 404) return { list: [], sha: undefined };
    if (!r.ok) throw new Error(explain(r));
    const j = await r.json(); return { list: JSON.parse(unb64(j.content) || "[]"), sha: j.sha };
  };
  const writeJson = async (list, sha, message) => {
    const r = await api("actualites.json", { method: "PUT", body: JSON.stringify({ message, content: b64(JSON.stringify(list, null, 2) + "\n"), branch: cfg.branch, sha }) });
    if (!r.ok) throw new Error(explain(r));
  };
  const putFile = async (path, base64, message) => {
    const r = await api(path, { method: "PUT", body: JSON.stringify({ message, content: base64, branch: cfg.branch }) });
    if (!r.ok) throw new Error(explain(r));
  };
  const removeFile = async (path, message) => { /* nettoyage d'image : sans bloquer en cas d'échec */
    try {
      const g = await api(path + "?ref=" + encodeURIComponent(cfg.branch));
      if (g.ok) await api(path, { method: "DELETE", body: JSON.stringify({ message, sha: (await g.json()).sha, branch: cfg.branch }) });
    } catch { }
  };
  /* vérifie le jeton ET le droit d'écriture sur le dépôt */
  const verify = async () => {
    const u = await fetch("https://api.github.com/user", { headers: H() });
    if (!u.ok) throw new Error(u.status === 401 ? "Jeton invalide ou expiré." : "Connexion impossible (" + u.status + ").");
    const user = await u.json();
    const r = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}`, { headers: H() });
    if (!r.ok) throw new Error("Dépôt introuvable avec ce jeton : vérifiez le compte, le dépôt et les permissions.");
    const info = await r.json();
    if (info.permissions && !info.permissions.push) throw new Error("Ce compte n'a pas les droits d'administrateur sur ce site.");
    return { login: user.login, name: user.name || user.login };
  };
  const resize = file => new Promise((ok, ko) => {
    const im = new Image(), u = URL.createObjectURL(file);
    im.onload = () => {
      const k = Math.min(1, 1200 / im.width), c = document.createElement("canvas");
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", .82).split(",")[1]);
    };
    im.onerror = () => ko(new Error("Image illisible."));
    im.src = u;
  });
  return { cfg, tok, saveCfg, setToken, remembered, logout, esc, today, readJson, writeJson, putFile, removeFile, verify, resize };
})();
