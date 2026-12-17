/* 500 English — app logic (no framework, no build step) */
(() => {
  "use strict";

  /* ---------- helpers ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = (n) => String(n).padStart(3, "0");
  const today = () => new Date().toLocaleDateString("sv-SE");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const icon = {
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    star: '<svg class="fillable" viewBox="0 0 24 24"><path d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-4-6 4V5.5a1 1 0 0 1 1-1z"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg>',
    settings: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
    speak: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24"><path d="M4 7h3.5c4.5 0 5.5 10 10 10H20M4 17h3.5c1.6 0 2.7-1.2 3.6-2.8M14.2 9.8C15 8.2 16 7 17.5 7H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    tap: '<svg viewBox="0 0 24 24"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V15a5 5 0 0 1-5 5h-1.2a5 5 0 0 1-3.9-1.9L5 15.4a1.5 1.5 0 0 1 2.3-1.9L9 15"/></svg>'
  };

  /* ---------- state ---------- */
  const STORE = "e5k_state_v1";
  const S = {
    theme: "auto", font: "md", hideId: false, rate: 1,
    done: {}, fav: {}, favQ: {}, days: {}, last: null, lv: {}, offline: false
  };
  function loadState() {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) { Object.assign(S, JSON.parse(raw)); return; }
      const old = JSON.parse(localStorage.getItem("eng500_mobile_v3") || "null");
      if (old) {
        Object.keys(old.completed || {}).forEach((k) => { if (old.completed[k]) S.done[k] = ""; });
        Object.keys(old.bookmarks || {}).forEach((k) => { if (old.bookmarks[k]) S.fav[k] = 1; });
        Object.keys(old.savedQuotes || {}).forEach((k) => { if (old.savedQuotes[k]) S.favQ[k] = 1; });
        if (old.theme) S.theme = old.theme;
        if (old.font) S.font = old.font;
        S.hideId = !!old.hideTranslations;
        S.last = old.activeId || null;
        save();
      }
    } catch (e) { /* fresh start */ }
  }
  let saveT;
  function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {} }, 60); }

  /* ---------- data ---------- */
  let META = null;
  const IDX = {};          // chapter -> [[id,n,tier,t,ti,kw,words]]
  const CHUNK = new Map(); // "ch-tier" -> Map(id -> conv)
  let QUOTES = null;       // array once loaded
  let quotesP = null;

  async function getJSON(path, opts) {
    const r = await fetch(path, opts);
    if (!r.ok) throw new Error(path + " " + r.status);
    return r.json();
  }
  const v = () => (META ? `?v=${META.version}` : "");
  async function loadMeta() {
    META = await getJSON("data/meta.json", { cache: "no-cache" });
    await Promise.all(META.chapters.map(async (c) => { IDX[c.id] = await getJSON(`data/index/ch${c.id}.json${v()}`); }));
  }
  async function loadChunk(ch, tier) {
    const key = ch + "-" + tier;
    if (CHUNK.has(key)) return CHUNK.get(key);
    const list = await getJSON(`data/content/ch${ch}/l${tier}.json${v()}`);
    const m = new Map(list.map((c) => [c.id, c]));
    CHUNK.set(key, m);
    return m;
  }
  function loadQuotes() {
    if (QUOTES) return Promise.resolve(QUOTES);
    if (!quotesP) {
      quotesP = Promise.all(META.quotes.chunks.map((c) => getJSON(`data/content/quotes/${c.file}${v()}`)))
        .then((parts) => (QUOTES = parts.flat().sort((a, b) => a.n - b.n)));
    }
    return quotesP;
  }
  const chMeta = (id) => META.chapters.find((c) => c.id === +id);
  const lvMeta = (tier) => META.levels[tier - 1];
  const chOf = (id) => +String(id).split("_")[0].slice(1);
  function entry(id) {
    const ch = chOf(id);
    const list = IDX[ch] || [];
    const i = list.findIndex((e) => e[0] === id);
    return i < 0 ? null : { ch, i, e: list[i], list };
  }
  function neighbor(id, dir) {
    const r = entry(id);
    if (!r) return null;
    const j = r.i + dir;
    if (j >= 0 && j < r.list.length) return r.list[j];
    const ch2 = r.ch + dir;
    const l2 = IDX[ch2];
    if (!l2 || !l2.length) return null;
    return dir > 0 ? l2[0] : l2[l2.length - 1];
  }
  const doneIn = (ch, tier) => (IDX[ch] || []).filter((e) => (tier ? e[2] === tier : true) && e[0] in S.done).length;
  const totalDone = () => Object.keys(S.done).length;
  function streak() {
    let n = 0;
    const d = new Date();
    if (!S.days[today()]) d.setDate(d.getDate() - 1);
    while (S.days[d.toLocaleDateString("sv-SE")]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  const mins = (w) => Math.max(1, Math.round(w / 100));

  /* ---------- appearance ---------- */
  const THEME_BG = { light: "#f6f3ec", sepia: "#f1e7d3", dark: "#121210" };
  const darkMq = matchMedia("(prefers-color-scheme: dark)");
  function applyLook() {
    const t = S.theme === "auto" ? (darkMq.matches ? "dark" : "light") : S.theme;
    document.documentElement.dataset.theme = t;
    document.documentElement.dataset.font = S.font;
    $("#themeColor").setAttribute("content", THEME_BG[t]);
  }
  darkMq.addEventListener?.("change", () => S.theme === "auto" && applyLook());

  /* ---------- toast ---------- */
  let toastT;
  function toast(msg, action, fn) {
    const el = $("#toast");
    el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ""}`;
    if (action) el.querySelector("button").onclick = () => { el.classList.remove("show"); fn(); };
    el.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove("show"), action ? 6000 : 2200);
  }

  /* ---------- router ---------- */
  const view = $("#view");
  const scrollMem = {};
  let route = { name: "", key: "" };
  function parse() {
    const h = location.hash.replace(/^#\/?/, "");
    const [path, qs] = h.split("?");
    const parts = path.split("/").filter(Boolean);
    const q = Object.fromEntries(new URLSearchParams(qs || ""));
    return { name: parts[0] || "home", arg: parts[1], q, key: h };
  }
  async function render() {
    const r = parse();
    scrollMem[route.key] = scrollY;
    stopSpeech();
    document.body.classList.toggle("reading", r.name === "baca");
    $$(".nav-item[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === (r.name === "baca" ? "bab" : r.name)));
    const sameView = route.name === r.name && route.arg === r.arg;
    route = r;
    try {
      if (r.name === "baca") await renderReader(r.arg);
      else if (r.name === "lanjut") { location.replace("#/baca/" + (S.last || IDX[1][0][0])); return; }
      else if (r.name === "bab") await renderChapter(+r.arg || 1, r.q);
      else if (r.name === "quotes") await renderQuotes(r.q);
      else if (r.name === "favorit") await renderFav(r.q);
      else renderHome();
    } catch (err) {
      console.error(err);
      view.innerHTML = `<div class="wrap"><div class="empty" style="padding-top:20vh"><b>Belum bisa dimuat</b>Cek koneksi internet, lalu coba lagi.<br><br><button class="btn primary" data-act="reload">Coba lagi</button></div></div>`;
    }
    if (!sameView) {
      view.classList.remove("enter");
      void view.offsetWidth;
      if (!reduceMotion) view.classList.add("enter");
      const y = scrollMem[r.key];
      scrollTo(0, r.name !== "baca" && y ? y : 0);
    }
    onScroll();
  }

  function topBar({ back, title, sub, right = "", brand = false }) {
    return `<header class="top">
      ${back ? `<a class="icon-btn" href="${back}" aria-label="Kembali">${icon.back}</a>` : ""}
      ${brand ? `<a class="brand" href="#/"><img src="icons/favicon.svg" alt="">500 English</a>` : `<div class="top-title">${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ""}</div>`}
      ${right}
      ${back || right.includes("settings") ? "" : `<button class="icon-btn settings-btn" data-act="settings" aria-label="Pengaturan">${icon.settings}</button>`}
    </header>`;
  }

  /* ---------- home ---------- */
  function greet() {
    const h = new Date().getHours();
    return h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 19 ? "Selamat sore" : "Selamat malam";
  }
  function quoteOfDay() {
    if (!QUOTES) return null;
    const d = new Date();
    const seed = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate();
    return QUOTES[(seed * 7919) % QUOTES.length];
  }
  function quoteCard(q, cls = "") {
    const on = q.n in S.favQ;
    return `<article class="card qcard ${cls}" data-q="${q.n}">
      <div class="q-body">
        <div class="q-cat">${esc(q.cat)}</div>
        <p class="q-en">${esc(q.en)}</p>
        ${S.hideId ? "" : `<p class="q-id">${esc(q.id)}</p>`}
        <p class="q-by">${esc(q.a)}${q.src ? ` <span>· ${esc(q.src)}</span>` : ""}</p>
      </div>
      <div class="q-actions">
        <button class="icon-btn ${on ? "on" : ""}" data-act="favq" aria-label="Simpan quote" aria-pressed="${on}">${icon.star}</button>
        <button class="icon-btn" data-act="speakq" aria-label="Dengarkan">${icon.speak}</button>
        <button class="icon-btn" data-act="copyq" aria-label="Salin">${icon.copy}</button>
        <span class="grow"></span>
        ${cls.includes("hero") ? `<button class="pill-btn" data-act="shuffle">${icon.shuffle} Acak</button>` : ""}
      </div>
    </article>`;
  }
  function renderHome() {
    const lastE = S.last && entry(S.last);
    const target = lastE ? (S.last in S.done ? neighbor(S.last, 1) || lastE.e : lastE.e) : IDX[1][0];
    const tch = chOf(target[0]);
    const cm = chMeta(tch);
    const lv = lvMeta(target[2]);
    const pct = Math.round((doneIn(tch) / Math.max(1, cm.total)) * 100);
    const totalConv = META.chapters.reduce((a, c) => a + c.total, 0);
    const qd = quoteOfDay();
    view.innerHTML = `
      ${topBar({ brand: true })}
      <div class="wrap hero">
        <p class="eyebrow">${greet()}</p>
        <h1 class="display">Ngobrol dulu, <em>fasih</em> kemudian.</h1>
        <div class="stats">
          <div class="stat"><b>${totalDone()}</b><span>dari ${totalConv} selesai</span></div>
          <div class="stat"><b>${streak()}</b><span>hari beruntun</span></div>
          <div class="stat"><b>${Object.keys(S.fav).length + Object.keys(S.favQ).length}</b><span>favorit</span></div>
        </div>
      </div>
      <div class="wrap section">
        <div class="section-h"><h2>${lastE ? "Lanjutkan" : "Mulai di sini"}</h2></div>
        <a class="card resume" href="#/baca/${target[0]}">
          <span class="kicker">Bab ${tch} · #${pad(target[1])} · ${esc(lv.name)}</span>
          <h3>${esc(target[3])}</h3>
          <p>${esc(target[4])}</p>
          <div class="bar"><i style="width:${pct}%"></i></div>
          <span class="go"><span>${esc(cm.title_id)} · ${pct}% · ± ${mins(target[6])} menit</span><span class="go-arrow">${icon.arrow}</span></span>
        </a>
      </div>
      <div class="wrap section" id="qodWrap">
        <div class="section-h"><h2>Quote hari ini</h2><a href="#/quotes">Semua ${META.quotes.total.toLocaleString("id-ID")}</a></div>
        ${qd ? quoteCard(qd, "hero") : `<div class="card qcard"><div class="boot" style="height:120px"><div class="boot-dot"></div></div></div>`}
      </div>
      <div class="wrap section">
        <div class="section-h"><h2>Lima bab</h2></div>
        <div class="chap-list">
          ${META.chapters.map((c) => `
            <a class="card chap" href="#/bab/${c.id}">
              <span class="chap-num">${String(c.id).padStart(2, "0")}</span>
              <h3>${esc(c.title_id)} <span>· ${esc(c.title)}</span></h3>
              <p>${esc(c.blurb)}</p>
              <div>
                <div class="levels-mini">${c.levels.map((l) => `<i style="--p:${l.count ? Math.round((doneIn(c.id, l.tier) / l.count) * 100) : 0}%" title="Level ${l.tier}"></i>`).join("")}</div>
                <div class="chap-meta">${c.total} percakapan · ${doneIn(c.id)} selesai</div>
              </div>
            </a>`).join("")}
        </div>
      </div>`;
    if (!qd) loadQuotes().then(() => { if (route.name === "home") { const w = $("#qodWrap .qcard"); if (w) w.outerHTML = quoteCard(quoteOfDay(), "hero"); } });
  }

  /* ---------- chapter ---------- */
  function rowHtml(e) {
    const done = e[0] in S.done, fav = e[0] in S.fav;
    return `<a class="row ${done ? "done" : ""}" href="#/baca/${e[0]}">
      <span class="row-n">${pad(e[1])}</span>
      <span class="row-t"><b>${esc(e[3])}</b><span>${esc(e[4])} · ${mins(e[6])} mnt</span></span>
      <span class="row-s">${fav ? `<span class="fav">${icon.star}</span>` : ""}<span class="tick ${done ? "done" : ""}">${done ? icon.check : ""}</span></span>
    </a>`;
  }
  function renderChapter(ch, q) {
    const cm = chMeta(ch);
    if (!cm) { location.replace("#/bab/1"); return; }
    const tier = +q.lv || S.lv[ch] || 1;
    S.lv[ch] = tier; save();
    const list = IDX[ch];
    const L = cm.levels[tier - 1];
    const items = list.filter((e) => e[2] === tier);
    view.innerHTML = `
      ${topBar({ title: `Bab ${ch}`, sub: cm.title })}
      <div class="wrap">
        <div class="chap-switch" role="tablist" aria-label="Pilih bab">
          ${META.chapters.map((c) => `<a class="chip-btn ${c.id === ch ? "on" : ""}" href="#/bab/${c.id}" role="tab" aria-selected="${c.id === ch}">${c.id}. ${esc(c.title_id)}</a>`).join("")}
        </div>
      </div>
      <div class="wrap chap-head" style="margin-top:18px">
        <div class="big"><span class="num">${String(ch).padStart(2, "0")}</span><h1>${esc(cm.title_id)}<small>${cm.total} percakapan · ${doneIn(ch)} selesai</small></h1></div>
        <p>${esc(cm.blurb)}</p>
        <div class="lv-rail" role="tablist" aria-label="Pilih level">
          ${cm.levels.map((l) => {
            const m = lvMeta(l.tier), d = doneIn(ch, l.tier);
            return `<a class="lv ${l.tier === tier ? "on" : ""}" href="#/bab/${ch}?lv=${l.tier}" role="tab" aria-selected="${l.tier === tier}">
              <div class="lv-n">Level ${l.tier}</div>
              <div class="lv-name">${esc(m.name)}</div>
              <div class="lv-range">#${l.from}–${l.to} · ${esc(m.cefr)}</div>
              <div class="bar"><i style="width:${l.count ? (d / l.count) * 100 : 0}%"></i></div>
              <div class="lv-count">${d}/${l.count} selesai</div>
            </a>`;
          }).join("")}
        </div>
        <label class="search"><span class="sr">Cari di bab ini</span>${icon.search}<input id="chSearch" type="search" placeholder="Cari judul, tema, idiom di bab ini…" autocomplete="off" enterkeyhint="search"></label>
        ${L.count < 200 ? `<p class="note" id="lvNote">Level ${tier} memuat percakapan #${L.from}–${L.to}. Saat ini ${L.count} dari 200 sudah tersedia, sisanya menyusul.</p>` : ""}
        <div class="list" id="chList">${items.length ? items.map(rowHtml).join("") : `<div class="empty"><b>Belum ada isi</b>Percakapan level ini sedang disiapkan.</div>`}</div>
      </div>`;
    const inp = $("#chSearch");
    let t;
    inp.addEventListener("input", () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const s = inp.value.trim().toLowerCase();
        const box = $("#chList");
        $("#lvNote")?.toggleAttribute("hidden", !!s);
        if (!s) { box.innerHTML = items.map(rowHtml).join(""); return; }
        const hits = list.filter((e) => (e[3] + " " + e[4] + " " + e[5]).toLowerCase().includes(s));
        let cur = 0, html = "";
        hits.forEach((e) => { if (e[2] !== cur) { cur = e[2]; html += `<div class="lv-sep">Level ${cur} · ${esc(lvMeta(cur).name)}</div>`; } html += rowHtml(e); });
        box.innerHTML = hits.length ? html : `<div class="empty"><b>Tidak ketemu</b>Coba kata lain, misalnya “coffee” atau “wawancara”.</div>`;
      }, 120);
    });
    requestAnimationFrame(() => $(".lv.on")?.scrollIntoView({ inline: "center", block: "nearest" }));
  }

  /* ---------- reader ---------- */
  let cur = null;
  async function renderReader(id) {
    const r = entry(id);
    if (!r) { location.replace("#/"); return; }
    const [, n, tier] = r.e;
    const conv = (await loadChunk(r.ch, tier)).get(id);
    if (!conv) throw new Error("missing " + id);
    cur = conv;
    S.last = id; save();
    const cm = chMeta(r.ch), lv = lvMeta(tier);
    const spk = {};
    conv.c.forEach((p, i) => { spk[p.n] = i % 4; });
    const color = (name) => `var(--s${((spk[name] ?? 0) % 4) + 1})`;
    const initial = (name) => esc((name || "?").trim().charAt(0).toUpperCase());
    const prev = neighbor(id, -1), next = neighbor(id, 1);
    const done = id in S.done, fav = id in S.fav;
    const words = r.e[6];
    view.innerHTML = `
      <div class="progress"><i id="prog"></i></div>
      ${topBar({ back: `#/bab/${r.ch}?lv=${tier}`, title: `Bab ${r.ch} · #${pad(n)}`, sub: `${cm.title_id} · Level ${tier}`,
        right: `<button class="pill-btn ${S.hideId ? "" : "on"}" data-act="toggleid" aria-pressed="${!S.hideId}" aria-label="Tampilkan terjemahan Indonesia">ID</button>
                <button class="icon-btn ${fav ? "on" : ""}" data-act="fav" aria-label="Simpan ke favorit" aria-pressed="${fav}">${icon.star}</button>` })}
      <article class="wrap art ${r.ch === 5 ? "ch5" : ""} ${S.hideId ? "hide-id" : ""}" id="art">
        <div class="art-kicker"><span class="chip accent">${esc(lv.name)} · ${esc(lv.cefr)}</span><span class="chip">± ${mins(words)} menit</span><span class="chip">${conv.d.length} kalimat</span></div>
        <h1>${esc(conv.t)}</h1>
        <p class="ti">${esc(conv.ti)}</p>
        <div class="scene"><p>${esc(conv.st)}</p><p>${esc(conv.sti)}</p></div>
        <div class="cast">${conv.c.map((p) => `<span class="cast-p" style="--c:${color(p.n)}"><span class="av">${initial(p.n)}</span><span><b>${esc(p.n)}</b><small>${esc(p.r)}</small></span></span>`).join("")}</div>
        <p class="hint" id="hint" ${S.hideId ? "" : "hidden"}>${icon.tap} Terjemahan disembunyikan. Ketuk kalimat untuk mengintip.</p>
        <div class="talk ${reduceMotion ? "" : "stagger"}" id="talk">
          ${conv.d.map((l, i) => `<div class="ln" data-i="${i}" style="--c:${color(l.s)};animation-delay:${Math.min(i, 10) * 35}ms">
            <span class="av">${initial(l.s)}</span>
            <div>
              <div class="ln-who"><b>${esc(l.s)}</b><button class="say" data-act="say" aria-label="Dengarkan kalimat">${icon.speak}</button></div>
              <p class="en" lang="en">${esc(l.en)}</p>
              <p class="idt">${esc(l.id)}</p>
            </div>
          </div>`).join("")}
        </div>
        ${conv.v && conv.v.length ? `<section class="vocab"><div class="section-h"><h2>Kosakata & ungkapan</h2></div><div class="vocab-grid">
          ${conv.v.map((x) => `<div class="vc"><b lang="en">${esc(x.t)}</b><em>${esc(x.k)}</em><p>${esc(x.m)}</p></div>`).join("")}
        </div></section>` : ""}
        ${next ? `<a class="card next-card" href="#/baca/${next[0]}"><small>Berikutnya · Bab ${chOf(next[0])} · #${pad(next[1])}</small><b>${esc(next[3])}</b><span class="chip" style="justify-self:start">${esc(lvMeta(next[2]).name)}</span></a>` : ""}
      </article>
      <div class="rbar">
        <a class="icon-btn" ${prev ? `href="#/baca/${prev[0]}"` : "disabled"} aria-label="Sebelumnya">${icon.back}</a>
        <button class="done-btn ${done ? "is-done" : ""}" data-act="done">${icon.check}<span>${done ? "Selesai" : "Tandai selesai"}</span></button>
        <a class="icon-btn" ${next ? `href="#/baca/${next[0]}"` : "disabled"} aria-label="Berikutnya">${icon.next}</a>
      </div>`;
  }
  function markDone() {
    if (!cur) return;
    const id = cur.id;
    const btn = $(".done-btn");
    if (id in S.done) {
      delete S.done[id];
      btn.classList.remove("is-done");
      btn.querySelector("span").textContent = "Tandai selesai";
      save();
      return;
    }
    S.done[id] = today();
    S.days[today()] = (S.days[today()] || 0) + 1;
    save();
    btn.classList.add("is-done", "pop");
    btn.querySelector("span").textContent = "Selesai";
    setTimeout(() => btn.classList.remove("pop"), 600);
    if (navigator.vibrate) navigator.vibrate(12);
    const r = entry(id), nx = neighbor(id, 1);
    if (nx && chOf(nx[0]) === r.ch && nx[2] > r.e[2]) return levelUp(r.ch, nx[2], nx[0]);
    const s = streak();
    if (nx) toast(s > 1 ? `Mantap, ${s} hari beruntun` : "Tersimpan sebagai selesai", "Lanjut", () => (location.hash = "#/baca/" + nx[0]));
    else toast("Semua bab tamat. Luar biasa!");
  }
  function levelUp(ch, tier, nextId) {
    const m = lvMeta(tier);
    const el = $("#levelup");
    const sparks = Array.from({ length: 10 }, (_, i) => `<i class="spark" style="--a:${i * 36}deg"></i>`).join("");
    el.innerHTML = `<div class="lu-card" role="dialog" aria-label="Naik level">
      <div class="lu-ring"><svg viewBox="0 0 112 112"><circle class="tr" cx="56" cy="56" r="48"/><circle class="fg" cx="56" cy="56" r="48"/></svg><b>${tier}</b>${sparks}</div>
      <h3>Naik ke Level ${tier}</h3>
      <p>Bab ${ch} · ${esc(m.name)} (${esc(m.cefr)}). Kalimatnya makin panjang dan kaya. Pelan-pelan saja.</p>
      <button class="btn primary" data-act="lu-go" data-next="${nextId}">Lanjut ke Level ${tier}</button>
      <button class="btn" data-act="lu-close" style="background:none;width:100%;margin-top:4px">Nanti dulu</button>
    </div>`;
    el.hidden = false;
  }

  /* ---------- speech ---------- */
  const synth = window.speechSynthesis;
  let voices = [];
  const pickVoices = () => { voices = (synth?.getVoices() || []).filter((x) => /^en[-_]/i.test(x.lang)); };
  if (synth) { pickVoices(); synth.addEventListener?.("voiceschanged", pickVoices); }
  function stopSpeech() { if (synth) synth.cancel(); $$(".say.playing").forEach((b) => b.classList.remove("playing")); $$(".ln.speaking").forEach((b) => b.classList.remove("speaking")); }
  function speak(text, who, btn, line) {
    if (!synth) { toast("Perangkat ini belum mendukung suara"); return; }
    const wasPlaying = btn && btn.classList.contains("playing");
    stopSpeech();
    if (wasPlaying) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = S.rate;
    const us = voices.filter((x) => /en[-_]US/i.test(x.lang));
    const pool = us.length ? us : voices;
    if (pool.length) u.voice = pool[(who || 0) % pool.length];
    if (btn) btn.classList.add("playing");
    if (line) line.classList.add("speaking");
    u.onend = u.onerror = () => { btn?.classList.remove("playing"); line?.classList.remove("speaking"); };
    synth.speak(u);
  }

  /* ---------- quotes ---------- */
  let qFilter = { cat: "ALL", s: "", shown: 0, list: [] };
  let io;
  async function renderQuotes(q) {
    view.innerHTML = `${topBar({ title: "Quotes", sub: `${META.quotes.total.toLocaleString("id-ID")} kutipan berbobot` })}<div class="wrap"><div class="boot"><div class="boot-dot"></div></div></div>`;
    await loadQuotes();
    if (route.name !== "quotes") return;
    const cats = Object.entries(META.quotes.cats).sort((a, b) => b[1] - a[1]);
    qFilter.cat = q.cat || "ALL";
    const hero = QUOTES[Math.floor(Math.random() * QUOTES.length)];
    view.innerHTML = `
      ${topBar({ title: "Quotes", sub: `${META.quotes.total.toLocaleString("id-ID")} kutipan berbobot` })}
      <div class="wrap" style="margin-top:8px">${quoteCard(hero, "hero")}</div>
      <div class="wrap section">
        <div class="chips" role="tablist" aria-label="Kategori">
          <a class="chip-btn ${qFilter.cat === "ALL" ? "on" : ""}" href="#/quotes">Semua<small>${META.quotes.total}</small></a>
          ${cats.map(([c, n]) => `<a class="chip-btn ${qFilter.cat === c ? "on" : ""}" href="#/quotes?cat=${encodeURIComponent(c)}">${esc(c)}<small>${n}</small></a>`).join("")}
        </div>
        <label class="search"><span class="sr">Cari quote</span>${icon.search}<input id="qSearch" type="search" placeholder="Cari kata, tokoh, atau film…" autocomplete="off" enterkeyhint="search"></label>
        <div class="qlist" id="qList"></div>
        <div class="sentinel" id="sentinel"></div>
      </div>`;
    const inp = $("#qSearch");
    let t;
    inp.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { qFilter.s = inp.value.trim().toLowerCase(); fillQuotes(true); }, 150); });
    fillQuotes(true);
    requestAnimationFrame(() => $(".chips .on")?.scrollIntoView({ inline: "center", block: "nearest" }));
  }
  function fillQuotes(reset) {
    const box = $("#qList");
    if (!box) return;
    if (reset) {
      const s = qFilter.s;
      qFilter.list = QUOTES.filter((x) => (qFilter.cat === "ALL" || x.cat === qFilter.cat) && (!s || (x.en + " " + x.id + " " + x.a + " " + x.src).toLowerCase().includes(s)));
      qFilter.shown = 0;
      box.innerHTML = qFilter.list.length ? "" : `<div class="empty"><b>Tidak ketemu</b>Coba kata lain.</div>`;
    }
    const nextN = Math.min(qFilter.shown + 24, qFilter.list.length);
    box.insertAdjacentHTML("beforeend", qFilter.list.slice(qFilter.shown, nextN).map((x) => quoteCard(x, "qitem")).join(""));
    qFilter.shown = nextN;
    io?.disconnect();
    if (qFilter.shown < qFilter.list.length) {
      io = new IntersectionObserver((en) => { if (en[0].isIntersecting) fillQuotes(false); }, { rootMargin: "600px" });
      io.observe($("#sentinel"));
    }
  }

  /* ---------- favorites ---------- */
  async function renderFav(q) {
    const tab = q.tab === "quotes" ? "quotes" : "conv";
    const convs = Object.keys(S.fav).map(entry).filter(Boolean).map((r) => r.e);
    let body;
    if (tab === "conv") {
      body = convs.length ? `<div class="list">${convs.map(rowHtml).join("")}</div>` : `<div class="empty"><b>Belum ada favorit</b>Ketuk ikon pita saat membaca untuk menyimpan percakapan.</div>`;
    } else {
      await loadQuotes();
      const qs = QUOTES.filter((x) => x.n in S.favQ);
      body = qs.length ? `<div class="qlist">${qs.map((x) => quoteCard(x, "qitem")).join("")}</div>` : `<div class="empty"><b>Belum ada quote tersimpan</b>Simpan quote yang ngena buat dibaca ulang.</div>`;
    }
    if (route.name !== "favorit") return;
    view.innerHTML = `
      ${topBar({ title: "Favorit", sub: "Yang kamu simpan" })}
      <div class="wrap" style="margin-top:6px">
        <div class="seg full" role="tablist">
          <a href="#/favorit" role="tab" class="${tab === "conv" ? "on" : ""}" aria-selected="${tab === "conv"}">Percakapan · ${convs.length}</a>
          <a href="#/favorit?tab=quotes" role="tab" class="${tab === "quotes" ? "on" : ""}" aria-selected="${tab === "quotes"}">Quotes · ${Object.keys(S.favQ).length}</a>
        </div>
        ${body}
      </div>`;
  }

  /* ---------- settings sheet ---------- */
  let installEvt = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; });
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  function seg(name, opts, curV) {
    return `<div class="seg full" role="radiogroup">${opts.map(([val, label]) => `<button role="radio" aria-checked="${String(val) === String(curV)}" class="${String(val) === String(curV) ? "on" : ""}" data-act="set" data-k="${name}" data-v="${val}">${label}</button>`).join("")}</div>`;
  }
  function sheetHtml() {
    const install = standalone ? "" : installEvt
      ? `<div class="set"><div class="set-l"><div><b>Pasang di layar utama</b><span>Buka seperti aplikasi, tanpa browser.</span></div><button class="btn primary" data-act="install">Pasang</button></div></div>`
      : isIOS ? `<div class="set"><div class="set-l"><div><b>Pasang di iPhone</b><span>Di Safari, ketuk Bagikan lalu “Tambah ke Layar Utama”.</span></div></div></div>` : "";
    return `<div class="grab"></div>
      <h2 id="sheetTitle">Pengaturan</h2>
      <div class="set"><div class="set-l"><div><b>Tema</b></div></div>${seg("theme", [["auto", "Otomatis"], ["light", "Terang"], ["sepia", "Sepia"], ["dark", "Gelap"]], S.theme)}</div>
      <div class="set"><div class="set-l"><div><b>Ukuran teks</b></div></div>${seg("font", [["sm", '<span style="font-size:.8rem">Aa</span>'], ["md", '<span style="font-size:.95rem">Aa</span>'], ["lg", '<span style="font-size:1.1rem">Aa</span>'], ["xl", '<span style="font-size:1.25rem">Aa</span>']], S.font)}</div>
      <div class="set"><div class="set-l"><div><b>Terjemahan Indonesia</b><span>Matikan untuk latihan, ketuk kalimat untuk mengintip.</span></div><button class="switch" role="switch" aria-checked="${!S.hideId}" data-act="toggleid" aria-label="Terjemahan Indonesia"></button></div></div>
      <div class="set"><div class="set-l"><div><b>Kecepatan suara</b></div></div>${seg("rate", [["0.75", "Pelan"], ["0.9", "Santai"], ["1", "Normal"]], S.rate)}</div>
      <div class="set"><div class="set-l"><div><b>Simpan untuk offline</b><span id="offTxt">${S.offline ? "Semua isi sudah tersimpan di perangkat ini." : "Unduh semua percakapan & quotes sekali, lalu bisa dipakai tanpa internet."}</span></div><button class="btn" data-act="offline" id="offBtn">${S.offline ? "Perbarui" : "Unduh"}</button></div></div>
      ${install}
      <div class="set"><div class="set-l"><div><b>Reset progres</b><span>Hapus tanda selesai, favorit, dan hari beruntun.</span></div><button class="btn danger" data-act="reset">Reset</button></div></div>
      <p class="sheet-foot">500 English · open source · versi ${esc(META?.version || "")}<br>${META ? META.chapters.reduce((a, c) => a + c.total, 0) : 0} percakapan · ${META?.quotes.total || 0} quotes</p>`;
  }
  function openSheet() {
    const sh = $("#sheet"), sc = $("#scrim");
    sh.innerHTML = sheetHtml();
    sh.hidden = sc.hidden = false;
    sh.classList.remove("closing"); sc.classList.remove("closing");
    document.body.style.overflow = "hidden";
    setTimeout(() => sh.querySelector("button")?.focus({ preventScroll: true }), 50);
  }
  function closeSheet() {
    const sh = $("#sheet"), sc = $("#scrim");
    if (sh.hidden) return;
    sh.classList.add("closing"); sc.classList.add("closing");
    document.body.style.overflow = "";
    setTimeout(() => { sh.hidden = sc.hidden = true; }, 240);
  }
  async function downloadAll() {
    const btn = $("#offBtn"), txt = $("#offTxt");
    btn.disabled = true;
    const urls = [];
    META.chapters.forEach((c) => c.levels.forEach((l) => { if (l.count) urls.push(`data/content/ch${c.id}/l${l.tier}.json${v()}`); }));
    META.quotes.chunks.forEach((c) => urls.push(`data/content/quotes/${c.file}${v()}`));
    let ok = 0;
    for (const u of urls) {
      try { await fetch(u); ok++; } catch (e) {}
      if (txt) txt.textContent = `Mengunduh… ${Math.round((ok / urls.length) * 100)}%`;
    }
    S.offline = ok === urls.length; save();
    if (txt) txt.textContent = S.offline ? "Semua isi sudah tersimpan di perangkat ini." : "Sebagian gagal. Cek koneksi lalu coba lagi.";
    if (btn) { btn.disabled = false; btn.textContent = "Perbarui"; }
  }

  /* ---------- events ---------- */
  let resetArmed = false;
  document.addEventListener("click", async (ev) => {
    const a = ev.target.closest("[data-act]");
    const line = ev.target.closest(".hide-id .ln");
    if (!a && line) { line.classList.toggle("reveal"); return; }
    if (!a) return;
    const act = a.dataset.act;
    if (act === "settings") return openSheet();
    if (act === "reload") return location.reload();
    if (act === "set") {
      const k = a.dataset.k;
      S[k] = k === "rate" ? +a.dataset.v : a.dataset.v;
      save(); applyLook();
      $$(`[data-k="${k}"]`).forEach((b) => { const on = b.dataset.v === a.dataset.v; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
      return;
    }
    if (act === "toggleid") {
      S.hideId = !S.hideId; save();
      $$('[data-act="toggleid"]').forEach((b) => { b.classList.toggle("on", !S.hideId); b.setAttribute(b.classList.contains("switch") ? "aria-checked" : "aria-pressed", !S.hideId); });
      const art = $("#art");
      if (art) { art.classList.toggle("hide-id", S.hideId); $$(".ln.reveal").forEach((l) => l.classList.remove("reveal")); $("#hint").hidden = !S.hideId; }
      else if (route.name === "quotes" || route.name === "home" || route.name === "favorit") render();
      return;
    }
    if (act === "fav" && cur) {
      const on = !(cur.id in S.fav);
      on ? (S.fav[cur.id] = 1) : delete S.fav[cur.id];
      save(); a.classList.toggle("on", on); a.setAttribute("aria-pressed", on);
      return toast(on ? "Disimpan ke Favorit" : "Dihapus dari Favorit");
    }
    if (act === "done") return markDone();
    if (act === "say") {
      const ln = a.closest(".ln");
      const l = cur.d[+ln.dataset.i];
      const who = cur.c.findIndex((p) => p.n === l.s);
      return speak(l.en, who < 0 ? 0 : who, a, ln);
    }
    const qc = a.closest("[data-q]");
    if (qc && QUOTES) {
      const qn = +qc.dataset.q;
      const qq = QUOTES.find((x) => x.n === qn);
      if (act === "favq") {
        const on = !(qn in S.favQ);
        on ? (S.favQ[qn] = 1) : delete S.favQ[qn];
        save(); a.classList.toggle("on", on); a.setAttribute("aria-pressed", on);
        return toast(on ? "Quote disimpan" : "Quote dihapus dari simpanan");
      }
      if (act === "speakq") return speak(qq.en, 0, a);
      if (act === "copyq") {
        const text = `“${qq.en}” — ${qq.a}`;
        try {
          if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text });
          else { await navigator.clipboard.writeText(text); toast("Disalin"); }
        } catch (e) {}
        return;
      }
      if (act === "shuffle") {
        let nq = QUOTES[Math.floor(Math.random() * QUOTES.length)];
        if (qFilter.list.length && route.name === "quotes") nq = qFilter.list[Math.floor(Math.random() * qFilter.list.length)];
        const tmp = document.createElement("div");
        tmp.innerHTML = quoteCard(nq, "hero swap");
        qc.replaceWith(tmp.firstElementChild);
        return;
      }
    }
    if (act === "install" && installEvt) { installEvt.prompt(); installEvt = null; return closeSheet(); }
    if (act === "offline") return downloadAll();
    if (act === "reset") {
      if (!resetArmed) { resetArmed = true; a.textContent = "Yakin? Ketuk lagi"; setTimeout(() => { resetArmed = false; if (a.isConnected) a.textContent = "Reset"; }, 3000); return; }
      Object.assign(S, { done: {}, fav: {}, favQ: {}, days: {}, last: null, lv: {} }); save();
      closeSheet(); toast("Progres direset"); return render();
    }
    if (act === "lu-go" || act === "lu-close") {
      $("#levelup").hidden = true;
      if (act === "lu-go") location.hash = "#/baca/" + a.dataset.next;
    }
  });
  $("#scrim").addEventListener("click", closeSheet);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeSheet(); $("#levelup").hidden = true; return; }
    if (route.name !== "baca" || e.target.matches("input,textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "arrowright") { const n = neighbor(cur.id, 1); if (n) location.hash = "#/baca/" + n[0]; }
    else if (k === "arrowleft") { const p = neighbor(cur.id, -1); if (p) location.hash = "#/baca/" + p[0]; }
    else if (k === "t") $('[data-act="toggleid"]')?.click();
    else if (k === "d") markDone();
    else if (k === "f") $('.top [data-act="fav"]')?.click();
  });

  // sheet: swipe down to close
  (() => {
    let y0 = null, dy = 0;
    const sh = $("#sheet");
    sh.addEventListener("touchstart", (e) => { if (sh.scrollTop <= 0) { y0 = e.touches[0].clientY; dy = 0; sh.style.transition = "none"; } }, { passive: true });
    sh.addEventListener("touchmove", (e) => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
    sh.addEventListener("touchend", () => { if (y0 === null) return; sh.style.transition = ""; sh.style.transform = ""; if (dy > 90) closeSheet(); y0 = null; });
  })();

  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      document.body.classList.toggle("scrolled", scrollY > 4);
      const p = $("#prog");
      if (p) { const h = document.documentElement.scrollHeight - innerHeight; p.style.setProperty("--p", h > 0 ? Math.min(1, scrollY / h) : 0); }
    });
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("hashchange", render);

  /* ---------- service worker ---------- */
  function registerSW() {
    if (!("serviceWorker" in navigator) || !/^https:|^http:\/\/(localhost|127\.)/.test(location.href)) return;
    navigator.serviceWorker.register("sw.js").then((reg) => {
      const ask = (w) => toast("Versi baru siap", "Muat ulang", () => w.postMessage("skipWaiting"));
      if (reg.waiting && navigator.serviceWorker.controller) ask(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w?.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) ask(w); });
      });
    }).catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded) { reloaded = true; location.reload(); } });
  }

  /* ---------- boot ---------- */
  loadState();
  applyLook();
  loadMeta().then(() => {
    render();
    loadQuotes().catch(() => {});
    registerSW();
  }).catch((e) => {
    console.error(e);
    view.innerHTML = `<div class="wrap"><div class="empty" style="padding-top:25vh"><b>Belum bisa dimuat</b>Buka sekali saat online supaya isinya tersimpan.<br><br><button class="btn primary" data-act="reload">Coba lagi</button></div></div>`;
  });
})();
