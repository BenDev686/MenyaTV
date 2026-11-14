/* Éditeur d'articles (titres, gras, listes, liens, images redimensionnables) + nettoyage du HTML.
   Le HTML est nettoyé à l'enregistrement ET à l'affichage : seules les balises ci-dessous sont autorisées. */
const Rich = (() => {
  const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const TAGS = { P: "p", H2: "h2", H3: "h3", STRONG: "strong", B: "strong", EM: "em", I: "em", UL: "ul", OL: "ol", LI: "li", BR: "br", A: "a", FIGURE: "figure", IMG: "img", FIGCAPTION: "figcaption" };
  const DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "NOSCRIPT", "TEMPLATE", "SVG", "MATH", "FORM", "INPUT", "BUTTON", "TEXTAREA", "SELECT"]);
  const BLOCK = new Set(["P", "H1", "H2", "H3", "H4", "UL", "OL", "LI", "FIGURE", "DIV", "BLOCKQUOTE"]);
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

  /* style d'une figure selon sa largeur (%) et son alignement */
  const figStyle = (w, a) => `width:${w}%;margin:24px ${a === "left" ? "auto 24px 0" : a === "right" ? "0 24px auto" : "auto"}`;
  const safeHref = h => {
    h = String(h || "").trim(); if (!h) return "";
    try { const u = new URL(h, "https://site.invalid/"); return /^(https?:|mailto:|tel:)$/.test(u.protocol) ? h : ""; } catch { return ""; }
  };
  const safeSrc = s => {
    s = String(s || "").trim();
    if (/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s)) return s;
    try { const u = new URL(s, "https://site.invalid/"); return /^https?:$/.test(u.protocol) ? s : ""; } catch { return ""; }
  };

  function clean(src, dst, doc) {
    for (const n of [...src.childNodes]) {
      if (n.nodeType === 3) { dst.appendChild(doc.createTextNode(n.nodeValue)); continue; }
      if (n.nodeType !== 1 || DROP.has(n.tagName)) continue;
      let tag = TAGS[n.tagName];
      if (n.tagName === "DIV") tag = [...n.children].some(c => BLOCK.has(c.tagName)) ? null : "p";
      if (n.tagName === "H1" || n.tagName === "H4") tag = "h2";
      if (!tag) { clean(n, dst, doc); continue; } /* balise inconnue : on garde seulement son contenu */
      const el = doc.createElement(tag);
      if (tag === "a") {
        const h = safeHref(n.getAttribute("href")); if (!h) { clean(n, dst, doc); continue; }
        el.setAttribute("href", h);
        if (/^https?:/i.test(h)) { el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener noreferrer"); }
      } else if (tag === "img") {
        const s = safeSrc(n.getAttribute("src")); if (!s) continue;
        el.setAttribute("src", s); el.setAttribute("alt", (n.getAttribute("alt") || "").slice(0, 300)); el.setAttribute("loading", "lazy");
      } else if (tag === "figure") {
        const w = clamp(parseInt(n.getAttribute("data-w"), 10) || 100, 10, 100), a = ["left", "center", "right"].includes(n.getAttribute("data-a")) ? n.getAttribute("data-a") : "center";
        el.setAttribute("data-w", w); el.setAttribute("data-a", a); el.setAttribute("style", figStyle(w, a));
      }
      if (tag !== "img" && tag !== "br") clean(n, el, doc);
      if (tag === "figure" && !el.querySelector("img")) continue;
      if (tag === "figcaption" && !el.textContent.trim()) continue;
      if ((tag === "p" || tag === "h2" || tag === "h3" || tag === "li") && !el.textContent.trim() && !el.querySelector("img")) continue;
      dst.appendChild(el);
    }
  }
  const sanitize = html => {
    const doc = document.implementation.createHTMLDocument(""), src = new DOMParser().parseFromString("<body>" + (html || "") + "</body>", "text/html").body;
    const out = doc.createElement("div"); clean(src, out, doc);
    /* texte nu au premier niveau → paragraphe */
    [...out.childNodes].forEach(n => { if (n.nodeType === 3) { if (n.nodeValue.trim()) { const p = doc.createElement("p"); p.textContent = n.nodeValue.trim(); out.replaceChild(p, n); } else n.remove(); } });
    return out.innerHTML;
  };
  const text = html => { const d = document.createElement("div"); d.innerHTML = sanitize(html); return d.textContent.replace(/\s+\n/g, "\n").trim(); };
  const imgPaths = html => { const d = document.createElement("div"); d.innerHTML = sanitize(html); return [...d.querySelectorAll("img")].map(i => i.getAttribute("src")).filter(s => /^images\/actualites\//.test(s)); };
  /* affichage public : HTML nettoyé + premier paragraphe en chapeau */
  const render = html => { const d = document.createElement("div"); d.innerHTML = sanitize(html); const p = d.querySelector(":scope > p"); if (p) p.classList.add("lead"); return d.innerHTML; };
  const fromText = t => String(t || "").split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>").join("");

  /* ---------- éditeur ---------- */
  const toDataURL = (file, maxW = 1200) => new Promise((ok, ko) => {
    const im = new Image(), u = URL.createObjectURL(file);
    im.onload = () => { const k = Math.min(1, maxW / im.width), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", .82)); };
    im.onerror = () => ko(new Error("Image illisible.")); im.src = u;
  });
  const PAGES = [["index.html", "Accueil"], ["direct.html", "Direct"], ["actualites.html", "Actualités"], ["contact.html", "Contact"], ["publicite.html", "Publicité"], ["a-propos.html", "À propos"]];

  function create(host, opts = {}) {
    document.execCommand("defaultParagraphSeparator", false, "p");
    host.classList.add("re");
    host.innerHTML = `
      <div class="re-bar" role="toolbar" aria-label="Mise en forme">
        <button type="button" data-c="h2" title="Intertitre">Titre</button>
        <button type="button" data-c="p" title="Paragraphe normal">Paragraphe</button>
        <button type="button" data-c="bold" title="Gras"><b>G</b></button>
        <button type="button" data-c="italic" title="Italique"><i>I</i></button>
        <button type="button" data-c="ul" title="Liste à puces">• Liste</button>
        <button type="button" data-c="ol" title="Liste numérotée">1. Liste</button>
        <button type="button" data-c="link" title="Créer un lien">🔗 Lien</button>
        <button type="button" data-c="unlink" title="Retirer le lien">Retirer le lien</button>
        <button type="button" data-c="img" title="Insérer une image">🖼 Image</button>
        <input type="file" accept="image/*" hidden>
      </div>
      <div class="re-panel" hidden>
        <strong>Image sélectionnée</strong>
        <label>Taille : <input type="range" min="10" max="100" step="5" data-p="w"> <output data-p="wo"></output></label>
        <span class="re-al" role="group" aria-label="Alignement"><button type="button" data-al="left">Gauche</button><button type="button" data-al="center">Centre</button><button type="button" data-al="right">Droite</button></span>
        <label>Texte alternatif : <input type="text" data-p="alt" maxlength="300" placeholder="Décrivez l'image"></label>
        <button type="button" class="del" data-p="rm">Supprimer l'image</button>
      </div>
      <div class="re-surface" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Contenu de l'article" spellcheck="true"></div>
      <div class="re-modal" hidden><div class="re-box" role="dialog" aria-label="Créer un lien">
        <h3>Créer un lien</h3>
        <label>Page ou article du site<select data-l="page"></select></label>
        <label>… ou adresse externe<input type="url" data-l="url" placeholder="https://exemple.com"></label>
        <label data-l="twrap">Texte du lien<input type="text" data-l="text" placeholder="Texte affiché"></label>
        <p class="re-err" data-l="err" role="alert"></p>
        <div><button type="button" class="send" data-l="ok">Insérer le lien</button> <button type="button" class="out" data-l="cancel">Annuler</button></div>
      </div></div>`;
    const $ = s => host.querySelector(s), surf = $(".re-surface"), bar = $(".re-bar"), file = $("input[type=file]"), panel = $(".re-panel"), modal = $(".re-modal");
    let saved = null, sel = null;

    const prepare = () => { /* figures non modifiables, légendes modifiables, paragraphe final */
      surf.querySelectorAll("figure").forEach(f => { f.contentEditable = "false"; let c = f.querySelector("figcaption"); if (!c) { c = document.createElement("figcaption"); f.appendChild(c); } c.contentEditable = "true"; c.dataset.ph = "Légende (facultative)"; });
      const last = surf.lastElementChild; if (!last || last.tagName === "FIGURE" || last.tagName === "UL" || last.tagName === "OL") surf.insertAdjacentHTML("beforeend", "<p><br></p>");
    };
    const remember = () => { const s = getSelection(); if (s.rangeCount && surf.contains(s.getRangeAt(0).commonAncestorContainer)) saved = s.getRangeAt(0).cloneRange(); };
    const restore = () => { surf.focus(); if (saved) { const s = getSelection(); s.removeAllRanges(); s.addRange(saved); } };
    document.addEventListener("selectionchange", () => { if (document.activeElement === surf) remember(); });

    const select = f => {
      if (sel) sel.classList.remove("sel"); sel = f;
      if (!f) { panel.hidden = true; return; }
      f.classList.add("sel"); panel.hidden = false;
      const w = +f.dataset.w || 100; panel.querySelector("[data-p=w]").value = w; panel.querySelector("[data-p=wo]").textContent = w + " %";
      panel.querySelector("[data-p=alt]").value = f.querySelector("img").getAttribute("alt") || "";
      panel.querySelectorAll("[data-al]").forEach(b => b.setAttribute("aria-pressed", b.dataset.al === (f.dataset.a || "center")));
    };
    const fit = f => { f.style.cssText = figStyle(+f.dataset.w || 100, f.dataset.a || "center"); };
    surf.addEventListener("click", e => select(e.target.closest("figure")));
    panel.addEventListener("input", e => {
      if (!sel) return; const p = e.target.dataset.p;
      if (p === "w") { sel.dataset.w = e.target.value; panel.querySelector("[data-p=wo]").textContent = e.target.value + " %"; fit(sel); }
      if (p === "alt") sel.querySelector("img").setAttribute("alt", e.target.value);
    });
    panel.addEventListener("click", e => {
      const al = e.target.closest("[data-al]"), rm = e.target.closest("[data-p=rm]");
      if (al && sel) { sel.dataset.a = al.dataset.al; fit(sel); select(sel); }
      if (rm && sel) { sel.remove(); select(null); prepare(); }
    });

    /* barre d'outils : on garde la sélection du texte */
    bar.addEventListener("mousedown", e => { if (e.target.closest("button")) e.preventDefault(); });
    const cmd = c => {
      surf.focus();
      if (c === "h2" || c === "p") document.execCommand("formatBlock", false, "<" + c + ">");
      else if (c === "bold" || c === "italic") document.execCommand(c);
      else if (c === "ul") document.execCommand("insertUnorderedList");
      else if (c === "ol") document.execCommand("insertOrderedList");
      else if (c === "unlink") document.execCommand("unlink");
      else if (c === "img") { remember(); file.click(); }
      else if (c === "link") openLink();
    };
    bar.addEventListener("click", e => { const b = e.target.closest("[data-c]"); if (b) cmd(b.dataset.c); });

    /* images : redimensionnées à l'import (1200 px max), taille d'affichage réglable ensuite */
    file.addEventListener("change", async () => {
      const f = file.files[0]; file.value = ""; if (!f) return;
      try {
        const src = await toDataURL(f, 1200);
        const fig = document.createElement("figure"); fig.dataset.w = "100"; fig.dataset.a = "center";
        const im = document.createElement("img"); im.src = src; im.alt = ""; fig.appendChild(im);
        restore(); let at = null; const s = getSelection();
        if (s.rangeCount) { at = s.getRangeAt(0).startContainer; while (at && at.parentNode !== surf) at = at.parentNode; }
        if (at && at.nodeType === 1) at.after(fig); else surf.appendChild(fig);
        fit(fig); prepare(); select(fig); fig.scrollIntoView({ block: "nearest" });
      } catch (err) { alert(err.message || "Image illisible."); }
    });

    /* liens : page du site, article, ou adresse externe */
    const pageSel = $("[data-l=page]");
    function openLink() {
      remember(); const collapsed = !saved || saved.collapsed;
      const arts = (opts.articles ? opts.articles() : []).map(a => [`actualite.html?id=${a.id}`, "Article : " + a.t]);
      const secs = (typeof SECTORS !== "undefined" ? SECTORS : []).map(s => [`secteur-${s.id}.html`, "Secteur : " + s.name]);
      pageSel.innerHTML = '<option value="">— Choisir —</option>' + [...PAGES.map(([u, n]) => [u, "Page : " + n]), ...secs, ...arts].map(([u, n]) => `<option value="${esc(u)}">${esc(n)}</option>`).join("");
      $("[data-l=url]").value = ""; $("[data-l=text]").value = ""; $("[data-l=err]").textContent = "";
      $("[data-l=twrap]").hidden = !collapsed; modal.hidden = false; pageSel.focus();
    }
    pageSel.addEventListener("change", () => { if (pageSel.value) $("[data-l=url]").value = ""; });
    $("[data-l=url]").addEventListener("input", () => { if ($("[data-l=url]").value) pageSel.value = ""; });
    const closeLink = () => { modal.hidden = true; };
    $("[data-l=cancel]").onclick = closeLink;
    $("[data-l=ok]").onclick = () => {
      const href = pageSel.value || $("[data-l=url]").value.trim(), err = $("[data-l=err]");
      if (!href) return err.textContent = "Choisissez une page du site ou saisissez une adresse.";
      if (!safeHref(href)) return err.textContent = "Adresse non valide (utilisez http(s)://, mailto: ou une page du site).";
      const collapsed = !saved || saved.collapsed, label = $("[data-l=text]").value.trim();
      if (collapsed && !label) return err.textContent = "Saisissez le texte du lien (ou sélectionnez d'abord du texte dans l'article).";
      closeLink(); restore();
      if (collapsed) document.execCommand("insertHTML", false, `<a href="${esc(href)}">${esc(label)}</a>`);
      else document.execCommand("createLink", false, href);
    };
    modal.addEventListener("keydown", e => { if (e.key === "Escape") closeLink(); if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); $("[data-l=ok]").click(); } });

    /* coller : texte brut (évite la mise en forme parasite de Word ou d'un site) */
    surf.addEventListener("paste", e => {
      e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData("text/plain").replace(/\r/g, "");
      const parts = t.split(/\n{2,}/).map(x => x.trim()).filter(Boolean);
      if (parts.length > 1) document.execCommand("insertHTML", false, parts.map(p => "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>").join(""));
      else document.execCommand("insertText", false, t);
    });
    surf.addEventListener("drop", e => { if (e.dataTransfer && e.dataTransfer.files.length) e.preventDefault(); });
    surf.addEventListener("input", () => { if (!surf.firstElementChild) surf.innerHTML = "<p><br></p>"; });
    surf.addEventListener("keydown", e => { if ((e.key === "Delete" || e.key === "Backspace") && sel && document.activeElement === surf && !surf.contains(getSelection().anchorNode)) { sel.remove(); select(null); prepare(); } });

    const api = {
      getHTML: () => sanitize(surf.innerHTML),
      setHTML: h => { select(null); surf.innerHTML = sanitize(h); prepare(); surf.querySelectorAll("figure").forEach(fit); },
      isEmpty: () => !text(surf.innerHTML) && !surf.querySelector("img"),
      clear: () => api.setHTML("")
    };
    api.setHTML("");
    return api;
  }
  return { sanitize, text, render, fromText, imgPaths, create };
})();
