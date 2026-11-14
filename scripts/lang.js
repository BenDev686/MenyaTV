/* ===== Langues du site : Français, Kirundi, Kiswahili, English =====
   - La langue choisie est mémorisée sur l'appareil (localStorage) ; le français reste la langue par défaut.
   - Les textes se traduisent à partir du dictionnaire de scripts/lang-data.js (clé = texte français).
   - Un texte absent du dictionnaire reste simplement en français : rien ne casse. */
const LANGS = [
  { c: "fr", n: "Français" },
  { c: "rn", n: "Kirundi" },
  { c: "sw", n: "Kiswahili" },
  { c: "en", n: "English" }
];
const I18N = (() => {
  const norm = s => String(s).replace(/\s+/g, " ").trim();
  const IDX = { fr: 0, rn: 1, sw: 2, en: 3 };
  const frOnly = document.body.hasAttribute("data-fr-only");   /* pages d'administration : toujours en français */
  let saved = ""; try { saved = localStorage.getItem("menya-lang") || ""; } catch { }
  const lang = !frOnly && IDX[saved] ? saved : "fr";
  const ci = IDX[lang];
  const MAP = new Map();
  (typeof LANG_ROWS !== "undefined" ? LANG_ROWS : []).forEach(r => MAP.set(norm(r[0]), r));

  /* secteurs : noms, descriptions et noms courts (menu, filtres) */
  const short = {};
  if (typeof SECTOR_I18N !== "undefined") SECTORS.forEach(s => {
    const t = SECTOR_I18N[s.id]; if (!t) return;
    short[s.id] = t.short[ci] || t.short[0];
    [["name", s.name], ["d", s.d]].forEach(([k, fr]) => MAP.set(norm(fr), t[k] ? [fr, ...t[k].slice(1)] : [fr]));
    MAP.set(norm(t.short[0]), t.short);
    if (ci) { s.name = t.name[ci] || s.name; s.d = t.d[ci] || s.d; }
    s.short = short[s.id]; S[s.id] = s.name;
  });

  /* T("texte français", {variable}) -> texte dans la langue choisie */
  const T = (fr, vars) => {
    const r = MAP.get(norm(fr)); let s = ci && r && r[ci] ? r[ci] : fr;
    if (vars) for (const k in vars) s = s.split("{" + k + "}").join(vars[k]);
    return s;
  };

  /* dates : Kirundi écrit à la main (les navigateurs ne le gèrent pas toujours) */
  const RN_MONTHS = ["Nzero", "Ruhuhuma", "Ntwarante", "Ndamukiza", "Rusama", "Ruheshi", "Mukakaro", "Myandagaro", "Nyakanga", "Gitugutu", "Munyonyo", "Kigarama"];
  const fmtDate = d => {
    const dt = d instanceof Date ? d : new Date(String(d).length <= 10 ? d + "T12:00:00" : d);
    if (isNaN(dt)) return "";
    if (lang === "rn") return dt.getDate() + " " + RN_MONTHS[dt.getMonth()] + " " + dt.getFullYear();
    return dt.toLocaleDateString({ fr: "fr-FR", sw: "sw", en: "en-GB" }[lang], { day: "numeric", month: "long", year: "numeric" });
  };

  /* version d'une publication dans la langue choisie (sinon version principale) */
  const pick = it => {
    const main = it.lang || "fr", v = lang !== main && it.tr && it.tr[lang];
    if (v && v.t) return { t: v.t, html: v.html, lang, translated: true, main };
    return { t: it.t, html: it.html, lang: main, translated: lang === main, main };
  };

  /* traduction du texte déjà présent dans la page */
  const INLINE = new Set(["A", "STRONG", "EM", "B", "I", "SPAN", "BR", "SMALL", "TIME", "ABBR", "MARK"]);
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "NOSCRIPT", "SVG"]);
  const ATTRS = ["placeholder", "alt", "title", "aria-label"];
  const keep = (raw, tr) => (raw.match(/^\s*/)[0]) + tr + (raw.match(/\s*$/)[0]);
  const apply = (root, onKey) => {
    /* 1) éléments à contenu mixte (texte + liens/gras) : traduits d'un bloc */
    root.querySelectorAll("*").forEach(el => {
      if (SKIP.has(el.tagName.toUpperCase()) || el.closest("[data-notr],[data-tr]") || !el.children.length) return;
      if (![...el.children].every(c => INLINE.has(c.tagName)) || ![...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())) return;
      const k = norm(el.innerHTML); onKey && onKey("html", k);
      const r = MAP.get(k); if (r && ci && r[ci]) { el.innerHTML = r[ci]; el.setAttribute("data-tr", ""); }
    });
    /* 2) textes simples */
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach(n => {
      const p = n.parentElement; if (!p || SKIP.has(p.tagName.toUpperCase()) || p.closest("[data-notr],[data-tr]")) return;
      const k = norm(n.nodeValue); if (!k) return; onKey && onKey("text", k);
      const r = MAP.get(k); if (r && ci && r[ci]) n.nodeValue = keep(n.nodeValue, r[ci]);
    });
    /* 3) attributs */
    root.querySelectorAll("*").forEach(el => ATTRS.forEach(a => {
      if (!el.hasAttribute(a) || el.closest("[data-notr]")) return; const k = norm(el.getAttribute(a)); onKey && onKey("attr", k);
      const r = MAP.get(k); if (r && ci && r[ci]) el.setAttribute(a, r[ci]);
    }));
  };
  const page = () => {
    document.documentElement.lang = lang;
    if (!ci) return;
    apply(document.body);
    const parts = document.title.split(" · "), t = MAP.get(norm(parts[0])); if (t && t[ci]) { parts[0] = t[ci]; document.title = parts.join(" · "); }
    document.querySelectorAll('meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[name="twitter:title"],meta[name="twitter:description"]').forEach(m => {
      const r = MAP.get(norm(m.content)); if (r && r[ci]) m.content = r[ci];
    });
  };

  /* sélecteur de langue dans l'en-tête */
  const picker = () => {
    const bar = document.querySelector("header .bar"); if (!bar || frOnly) return;
    const d = document.createElement("div"); d.className = "lang";
    d.innerHTML = `<select id="lang" aria-label="Langue · Ururimi · Lugha · Language">${LANGS.map(l => `<option value="${l.c}"${l.c === lang ? " selected" : ""}>${l.n}</option>`).join("")}</select>`;
    bar.insertBefore(d, document.getElementById("menu"));
    d.firstChild.addEventListener("change", e => { try { localStorage.setItem("menya-lang", e.target.value); } catch { } location.reload(); });
  };
  const set = c => { try { localStorage.setItem("menya-lang", c); } catch { } location.reload(); };

  page(); picker();
  return { lang, T, fmtDate, pick, apply, set, MAP, norm };
})();
const T = I18N.T, LANG = I18N.lang, fmtDate = I18N.fmtDate;
