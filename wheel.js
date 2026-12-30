import { getApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
  getFirestore, collection, getDocs, doc, getDoc, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const db = getFirestore(getApp());

const TAU = Math.PI * 2;
const PALETTE = [
  ["#0f6f68", "#22c3b4"],
  ["#a9611a", "#f3ad45"],
  ["#962a25", "#ee6f63"],
  ["#264f88", "#63a5f0"],
  ["#52399a", "#a082ea"],
  ["#276a3f", "#5fcf88"]
];

let items = [];
let loaded = false;
let rot = 0;
let spinning = false;
let picked = null;
let size = 300;
let blink = 0;

/* Christmas decorations, switched from the admin page (settings/xmas, field "on").
   XMAS is what the open modal uses. xmasWanted is what the admin last set;
   it takes effect the next time the wheel is opened (never while it is open).
   No setting in the database = on, as before. */
let XMAS = true;
let xmasWanted = true;
let keyBound = false;
onSnapshot(doc(db, "settings", "xmas"), (snap) => {
  xmasWanted = !snap.exists() || snap.data().on !== false;
});

const imgCache = {};

function $(id) { return document.getElementById(id); }

function toast(msg, type) {
  if (typeof window.showToast === "function") window.showToast(msg, type || "error");
}

function colorIdx(i, n) {
  let k = i % PALETTE.length;
  if (i === n - 1 && n > 1 && k === 0) k = 3;
  return k;
}

function nameOf(c) {
  return String(c.nameAr || c.nameEn || "").trim();
}

function getImg(url) {
  if (!url) return null;
  let e = imgCache[url];
  if (!e) {
    const im = new Image();
    e = imgCache[url] = { im: im, ok: false, fail: false };
    im.onload = () => { e.ok = true; draw(); };
    im.onerror = () => { e.fail = true; };
    im.src = url;
  }
  return e.ok ? e.im : null;
}

/* ---------------- entry card on the categories page ---------------- */

function mountEntry() {
  const grid = $("categoriesGridContainer");
  if (!grid || $("wlEntry")) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "wlEntry";
  btn.className = "wl-entry";
  btn.innerHTML =
    '<span class="wl-entry-ico">🎡</span>' +
    '<span class="wl-entry-txt"><b>Meal & Wheel</b><small>مش عارف شو تاكل؟ لف الدولاب</small></span>' +
    '<span class="wl-entry-go">‹</span>';
  btn.addEventListener("click", openWheel);
  grid.parentNode.insertBefore(btn, grid);
}

/* ---------------- modal ---------------- */

function mountModal() {
  if ($("wlModal")) return;

  const m = document.createElement("div");
  m.id = "wlModal";
  m.className = "wl-modal";
  m.hidden = true;
  m.innerHTML =
    '<div class="wl-card" role="dialog" aria-label="Meal & Wheel">' +
      '<button type="button" class="wl-close" data-wl="close" aria-label="إغلاق">×</button>' +
      '<button type="button" class="wl-mute" id="wlMute" data-wl="mute" aria-label="الصوت">🔊</button>' +
      '<h2 class="wl-title"Meal & Wheel</h2>' +
      '<p class="wl-sub" id="wlSub">لف الدولاب</p>' +
      '<div class="wl-stage">' +
        '<div class="wl-pointer"></div>' +
        '<canvas id="wlCanvas"></canvas>' +
        '<button type="button" class="wl-spin" id="wlSpin" data-wl="spin">SPIN</button>' +
      "</div>" +
      '<div class="wl-result" id="wlResult" hidden>' +
        '<div class="wl-result-pic" id="wlPic"></div>' +
        '<div class="wl-result-label">اختيار موفّق</div>' +
        '<div class="wl-result-name" id="wlName"></div>' +
        '<div class="wl-actions">' +
          '<button type="button" class="wl-btn is-main" data-wl="go">افتح القسم</button>' +
          '<button type="button" class="wl-btn" data-wl="again">لف مرة تانية</button>' +
        "</div>" +
      "</div>" +
    "</div>";
  document.body.appendChild(m);
  if (XMAS) xmasMount(m.querySelector(".wl-card"));

  m.addEventListener("click", (e) => {
    if (e.target === m) return closeWheel();
    const b = e.target.closest("[data-wl]");
    if (!b) return;
    const act = b.getAttribute("data-wl");
    if (act === "close") closeWheel();
    else if (act === "spin" || act === "again") spin();
    else if (act === "go") go();
    else if (act === "mute") {
      muted = !muted;
      try { localStorage.setItem("wl_muted", muted ? "1" : "0"); } catch (e) {}
      if (muted) stopWin();
      updateMuteBtn();
    }
  });

  if (!keyBound) {
    keyBound = true; /* bind once, even if the modal is rebuilt */
    document.addEventListener("keydown", (e) => {
      const open = $("wlModal");
      if (e.key === "Escape" && open && !open.hidden) closeWheel();
    });
  }
}

function setup() {
  const canvas = $("wlCanvas");
  if (!canvas) return;
  size = Math.max(250, Math.min(340, window.innerWidth - (XMAS ? 100 : 64)));
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = canvas.height = Math.round(size * dpr);
  canvas.style.width = canvas.style.height = size + "px";
  canvas.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
  if (XMAS) xmasSetup();
}

function drawBadge(ctx, cx, d, url, hue) {
  const r = d / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, 0, r, 0, TAU);
  ctx.closePath();
  ctx.fillStyle = "rgba(255,255,255,.92)";
  ctx.fill();
  ctx.clip();

  const im = getImg(url);
  if (im && im.naturalWidth) {
    const s = Math.max(d / im.naturalWidth, d / im.naturalHeight);
    const w = im.naturalWidth * s;
    const h = im.naturalHeight * s;
    ctx.drawImage(im, cx - w / 2, -h / 2, w, h);
  } else {
    ctx.fillStyle = hue;
    ctx.fillRect(cx - r, -r, d, d);
    ctx.fillStyle = "#fff";
    ctx.font = Math.round(d * 0.55) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🍽", cx, 1);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, 0, r, 0, TAU);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#f6d68e";
  ctx.stroke();
}

function draw() {
  const canvas = $("wlCanvas");
  if (!canvas || !items.length) return;
  const ctx = canvas.getContext("2d");
  const n = items.length;
  const c = size / 2;
  const R = c - 17;
  const seg = TAU / n;
  const hub = 38;

  ctx.clearRect(0, 0, size, size);

  /* outer golden ring */
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, "#f9e2a3");
  g.addColorStop(0.5, "#c78a2c");
  g.addColorStop(1, "#f3cf80");
  ctx.beginPath();
  ctx.arc(c, c, c - 2, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(c, c, R + 3, 0, TAU);
  ctx.fillStyle = "#1a1208";
  ctx.fill();

  /* segments */
  const badge = Math.max(26, Math.min(54, R * seg * 0.62)); /* size of the food photos */

  for (let i = 0; i < n; i++) {
    const a0 = rot + i * seg;
    const pal = PALETTE[colorIdx(i, n)];

    const rg = ctx.createRadialGradient(c, c, hub, c, c, R);
    rg.addColorStop(0, pal[0]);
    rg.addColorStop(1, pal[1]);

    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.arc(c, c, R, a0, a0 + seg);
    ctx.closePath();
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(246,214,142,.85)";
    ctx.stroke();

    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(a0 + seg / 2);

    const bx = R - 12 - badge / 2;
    drawBadge(ctx, bx, badge, items[i].img, pal[0]);
    ctx.restore();
  }

  if (XMAS) xmasDividers(ctx, c, R, hub, seg, n);

  /* bulbs on the ring */
  const bulbs = 24;
  const br = c - 9;
  for (let i = 0; i < bulbs; i++) {
    const a = (i / bulbs) * TAU - Math.PI / 2;
    const lit = (i + blink) % 2 === 0;
    ctx.beginPath();
    ctx.arc(c + Math.cos(a) * br, c + Math.sin(a) * br, 3.4, 0, TAU);
    ctx.fillStyle = lit ? "#fffbe6" : "#9a6a1c";
    if (lit) {
      ctx.shadowColor = "#ffe27a";
      ctx.shadowBlur = 9;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  /* hub */
  const hg = ctx.createRadialGradient(c, c, 4, c, c, hub + 6);
  hg.addColorStop(0, "#2a2112");
  hg.addColorStop(1, "#0d0a05");
  ctx.beginPath();
  ctx.arc(c, c, hub + 5, 0, TAU);
  ctx.fillStyle = "#e7bd63";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c, c, hub, 0, TAU);
  ctx.fillStyle = hg;
  ctx.fill();
}

function buildItems(list) {
  return list
      .filter((c) => nameOf(c))
      .sort((a, b) => {
        const x = a.order != null ? Number(a.order) : 999;
        const y = b.order != null ? Number(b.order) : 999;
        return x - y;
      })
      .map((c) => ({ id: c.id, name: nameOf(c), img: c.imgUrl || "", sound: c.soundUrl || "", raw: c }));
}

async function loadItems() {
  // 1) The categories script.js already has live — no extra Firestore read,
  //    and always up to date with what the admin just changed.
  const shared = typeof window.getLoadedCategories === "function"
    ? window.getLoadedCategories()
    : null;
  if (shared && shared.length) {
    items = buildItems(shared);
    loaded = items.length > 0;
    items.forEach((it) => getImg(it.img));
    return loaded;
  }

  // 2) Fallback (live list not there yet): read once, as before.
  if (loaded) return true;
  try {
    const snap = await getDocs(collection(db, "categories"));
    items = buildItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    loaded = items.length > 0;
    items.forEach((it) => getImg(it.img));
    return loaded;
  } catch (e) {
    console.error("wheel load:", e);
    return false;
  }
}

async function openWheel() {
  if (xmasWanted !== XMAS) {
    XMAS = xmasWanted;
    const old = $("wlModal");
    if (old) old.remove(); /* rebuilt below with the new setting */
  }
  mountModal();
  const m = $("wlModal");
  m.hidden = false;
  document.body.style.overflow = "hidden";
  updateMuteBtn();
  $("wlResult").hidden = true;
  picked = null;

  const sub = $("wlSub");
  const spinBtn = $("wlSpin");
  spinBtn.disabled = true;
  sub.textContent = "جاري التحميل...";

  const ok = await loadItems();
  if (!ok) {
    sub.textContent = "تعذّر تحميل الأقسام. جرّب مرة تانية.";
    toast("تعذّر تحميل الأقسام", "error");
    return;
  }
  sub.textContent = "لف الدولاب وشوف شو رح تاكل اليوم";
  spinBtn.disabled = false;
  setup();
}

function closeWheel() {
  if (spinning) return;
  stopWin();
  if (XMAS) xmasStop();
  const m = $("wlModal");
  if (m) m.hidden = true;
  document.body.style.overflow = "";
}

function spin() {
  if (spinning || !items.length) return;
  spinning = true;
  audio();
  $("wlResult").hidden = true;
  $("wlSpin").disabled = true;

  const n = items.length;
  const seg = TAU / n;
  const idx = Math.floor(Math.random() * n);
  unlockWin(soundFor(items[idx]));
  const jitter = (Math.random() - 0.5) * seg * 0.7;
  const target = -Math.PI / 2 - (idx + 0.5) * seg + jitter;
  const delta =
    ((((target - rot) % TAU) + TAU) % TAU) + TAU * (5 + Math.floor(Math.random() * 3));
  const start = rot;
  const dur = 5000;
  const t0 = performance.now();
  let lastSeg = -1;
  let lastTick = 0;

  function frame(now) {
    const p = Math.min(1, (now - t0) / dur);
    rot = start + delta * (1 - Math.pow(1 - p, 4));
    blink = Math.floor((now - t0) / 140) % 2;
    const cur = Math.floor(((((-Math.PI / 2 - rot) % TAU) + TAU) % TAU) / seg);
    if (cur !== lastSeg && now - lastTick > 55) { tick(); lastTick = now; }
    lastSeg = cur;
    draw();
    if (p < 1) requestAnimationFrame(frame);
    else finish(idx);
  }
  requestAnimationFrame(frame);
}

function finish(idx) {
  spinning = false;
  blink = 0;
  draw();
  picked = items[idx];
  $("wlSpin").disabled = false;
  $("wlName").textContent = picked.name;

  const pic = $("wlPic");
  pic.innerHTML = "";
  if (picked.img) {
    const im = document.createElement("img");
    im.src = picked.img;
    im.alt = "";
    pic.appendChild(im);
    pic.hidden = false;
  } else {
    pic.hidden = true;
  }

  $("wlResult").hidden = false;
  playWin();
  confetti();
  try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {}
}

function go() {
  if (!picked) return;
  const p = picked;
  closeWheel();
  if (typeof window.openRestaurantsByCategory === "function") {
    window.openRestaurantsByCategory(p.id, p.name, p.img || "", null);
  }
}

/* ---------------- sound ---------------- */

let actx = null;
let muted = false;
try { muted = localStorage.getItem("wl_muted") === "1"; } catch (e) {}

function audio() {
  if (!actx) {
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  }
  if (actx.state === "suspended") actx.resume();
  return actx;
}

function tone(freq, start, dur, type, vol) {
  const a = audio();
  if (!a || muted) return;
  const o = a.createOscillator();
  const g = a.createGain();
  const t = a.currentTime + start;
  o.type = type || "sine";
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function tick() {
  const a = audio();
  if (!a || muted) return;
  const t = a.currentTime;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(1400, t);
  o.frequency.exponentialRampToValueAtTime(500, t + 0.04);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.12, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  o.connect(g);
  g.connect(a.destination);
  o.start(t);
  o.stop(t + 0.08);
}

/* ---------------- win sound (WebAudio, iPhone-safe) ----------------
   The sound is decoded into memory and played through the same audio engine
   that already makes the tick sounds. Once the SPIN tap has woken it up,
   iPhone lets it play at the end of the spin without any other tap.
   If the category's own file can't be read, the default win.mp3 plays. */

const DEFAULT_SOUND = ""; /* no default: a category without a sound stays silent */

/* =====================================================================
   SOUNDS PER CATEGORY  (edit here)
   Left side  = the category name exactly as it shows on the wheel
                (capital letters don't matter).
   Right side = the mp3 file name you uploaded to GitHub (same folder as index.html).
   To add a category: add one new line, and don't forget the comma at the end.
   ===================================================================== */
const SOUND_MAP_RAW = {
  "Farooj": "chickenn.mp3",
  "Sushi": "sush.mp3",
  "Mashewe": "mashewe.mp3",
   "Snack": "chickenn.mp3",
   "Pizza": "pizza.mp3",
   "sea food": "seafood2.mp3",
   "pasta": "pizza.mp3",
   "shawarma": "shawarma.mp3",
   "dessert": "dessertt.mp3",
};
const SOUND_MAP = {};
Object.keys(SOUND_MAP_RAW).forEach((k) => { SOUND_MAP[k.trim().toLowerCase()] = SOUND_MAP_RAW[k]; });
const bufCache = {};
let curBufP = null;
let winNode = null;
let winToken = 0;

/* Debug line: open the site with ?wldebug=1 to see what the sound is doing. */
let DEBUG = false;
try { DEBUG = /[?&]wldebug/.test(location.search); } catch (e) {}
let dbgLines = [];

function dbg(msg) {
  if (!DEBUG) return;
  dbgLines.push(msg);
  if (dbgLines.length > 14) dbgLines.shift();
  let box = $("wlDbg");
  if (!box) {
    const card = document.querySelector("#wlModal .wl-card");
    if (!card) return;
    box = document.createElement("pre");
    box.id = "wlDbg";
    box.style.cssText = "margin:10px 0 0;padding:8px;background:#000;color:#9f9;font:11px/1.4 monospace;text-align:left;direction:ltr;white-space:pre-wrap;border-radius:8px";
    card.appendChild(box);
  }
  box.textContent = dbgLines.join("\n");
}

function soundFor(item) {
  const raw = (item && item.raw) || {};
  const names = [item && item.name, raw.nameAr, raw.nameEn, item && item.id]
    .map((x) => String(x || "").trim().toLowerCase())
    .filter(Boolean);
  let file = "";
  for (const n of names) {
    if (SOUND_MAP[n]) { file = SOUND_MAP[n]; break; }
  }
  dbg("category: " + (names[0] || "?") + " -> " + (file || "no sound"));
  return String(file || "").trim().replace(/^\/+/, "");
}

function fullUrl(src) {
  try { return new URL(src, document.baseURI).href; } catch (e) { return src; }
}

function loadBuf(src) {
  const url = fullUrl(src);
  if (!bufCache[url]) {
    bufCache[url] = (async () => {
      try {
        let ab;
        if (/^data:/i.test(url)) {
          const bin = atob(url.slice(url.indexOf(",") + 1));
          const u8 = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          ab = u8.buffer;
        } else {
          const r = await fetch(url);
          if (!r.ok) throw new Error("http " + r.status);
          ab = await r.arrayBuffer();
        }
        const a = audio();
        if (!a) throw new Error("no audio");
        const buf = await new Promise((res, rej) => {
          const p = a.decodeAudioData(ab, res, rej);
          if (p && p.catch) p.catch(rej);
        });
        dbg("loaded " + "sound " + buf.duration.toFixed(1) + "s");
        return buf;
      } catch (e) {
        dbg("load FAIL " + (e && e.message));
        delete bufCache[url];
        return null;
      }
    })();
  }
  return bufCache[url];
}

function unlockWin(src) {
  if (DEBUG) { try { dbg("bucket " + getApp().options.storageBucket); dbg("sound " + String(src).slice(0, 60)); } catch (e) {} }
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
  const a = audio();
  if (a) {
    try {
      const s = a.createBufferSource();
      s.buffer = a.createBuffer(1, 1, 22050);
      s.connect(a.destination);
      s.start(0);
    } catch (e) {}
  }
  curBufP = src ? loadBuf(src) : null;
}

function stopNode() {
  if (winNode) { try { winNode.stop(); } catch (e) {} winNode = null; }
}

async function playWin() {
  if (muted) return;
  const token = ++winToken;
  let buf = null;
  try { buf = curBufP ? await curBufP : null; } catch (e) {}
  if (!buf) { dbg(curBufP ? "sound could not be played" : "no sound set for this category"); return; }
  if (token !== winToken || muted) return;

  const a = audio();
  if (buf && a) {
    stopNode();
    try {
      const s = a.createBufferSource();
      s.buffer = buf;
      s.connect(a.destination);
      s.start(0);
      winNode = s;
      dbg("play ok state=" + a.state);
      return;
    } catch (e) { dbg("play FAIL " + (e && e.name)); }
  }
}

function stopWin() {
  winToken++;
  stopNode();
}

/* ---------------- confetti / fireworks ---------------- */

let confettiRun = 0;

function confetti() {
  const m = $("wlModal");
  if (!m) return;
  try {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  } catch (e) {}

  const run = ++confettiRun;
  let cv = $("wlConfetti");
  if (!cv) {
    cv = document.createElement("canvas");
    cv.id = "wlConfetti";
    cv.className = "wl-confetti";
    m.appendChild(cv);
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = m.clientWidth;
  const H = m.clientHeight;
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  cv.style.width = W + "px";
  cv.style.height = H + "px";
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = ["#f6d68e", "#22c3b4", "#ee6f63", "#63a5f0", "#a082ea", "#5fcf88", "#fff6d6"];
  const parts = [];
  const t0 = performance.now();

  function add(x, y, ang, spd, kind) {
    const a = ang + (Math.random() - 0.5) * (kind === "spark" ? Math.PI * 2 : 0.9);
    const v = spd * (0.45 + Math.random() * 0.75);
    parts.push({
      x: x, y: y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      w: 5 + Math.random() * 6,
      h: 3 + Math.random() * 5,
      rot: Math.random() * TAU,
      vr: (Math.random() - 0.5) * 0.4,
      color: colors[Math.floor(Math.random() * colors.length)],
      kind: kind,
      born: performance.now(),
      life: kind === "spark" ? 1100 + Math.random() * 500 : 2400 + Math.random() * 900
    });
  }

  function cannon(x, y, ang) {
    for (let i = 0; i < 55; i++) add(x, y, ang, 15, "paper");
  }

  function firework(x, y) {
    for (let i = 0; i < 46; i++) add(x, y, 0, 7, "spark");
  }

  cannon(W * 0.08, H * 0.9, -Math.PI * 0.36);
  cannon(W * 0.92, H * 0.9, -Math.PI * 0.64);
  firework(W * 0.5, H * 0.3);
  setTimeout(() => { if (run === confettiRun) firework(W * (0.2 + Math.random() * 0.6), H * (0.2 + Math.random() * 0.2)); }, 380);
  setTimeout(() => { if (run === confettiRun) firework(W * (0.2 + Math.random() * 0.6), H * (0.2 + Math.random() * 0.25)); }, 760);

  let last = t0;
  function frame(now) {
    if (run !== confettiRun) return;
    const dt = Math.min(2.5, (now - last) / 16.67);
    last = now;
    ctx.clearRect(0, 0, W, H);

    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      const age = now - p.born;
      if (age > p.life || p.y > H + 30) { parts.splice(i, 1); continue; }

      p.vy += (p.kind === "spark" ? 0.12 : 0.28) * dt;
      p.vx *= Math.pow(p.kind === "spark" ? 0.96 : 0.985, dt);
      p.vy *= Math.pow(p.kind === "spark" ? 0.96 : 0.99, dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;

      ctx.globalAlpha = Math.max(0, Math.min(1, (p.life - age) / 500));
      ctx.fillStyle = p.color;
      if (p.kind === "spark") {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.4, 0, TAU);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 2)) + 1);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;

    if (parts.length || now - t0 < 900) requestAnimationFrame(frame);
    else cv.remove();
  }
  requestAnimationFrame(frame);
}

/* ---------------- admin: per-category sound ---------------- */

function ensureSoundField() {
  if ($("adminCatSound")) return;
  const img = $("adminCatImg");
  const grp = img && img.closest(".admin-form-group");
  if (!grp) return;

  const box = document.createElement("div");
  box.className = "field admin-form-group";
  box.innerHTML =
    '<label class="field-label" for="adminCatSound">صوت القسم عند الفوز (اختياري)</label>' +
    '<input class="field-control" type="text" id="adminCatSound" placeholder="مثال: pizza.mp3 أو رابط مباشر" dir="ltr">' +
    '<div class="upload-help-text">اكتب اسم ملف الصوت اللي رفعته على GitHub. إذا تركته فاضي بيشتغل الصوت العادي.</div>';
  grp.after(box);
}

document.addEventListener("change", (e) => {
  const inp = e.target;
  if (!inp || inp.id !== "adminCatSoundFile") return;
  const f = inp.files && inp.files[0];
  if (!f) return;
  const MAX = 250 * 1024;
  if (!/\.mp3$/i.test(f.name) && f.type !== "audio/mpeg") {
    toast("الملف لازم يكون mp3", "error"); inp.value = ""; return;
  }
  if (f.size > MAX) {
    toast("حجم الصوت كبير (" + Math.round(f.size / 1024) + "KB). الحد الأقصى 250KB. قصّ الأغنية أو صغّر حجمها.", "error");
    inp.value = ""; return;
  }
  const rd = new FileReader();
  rd.onload = () => {
    ensureSoundField();
    const field = $("adminCatSound");
    if (!field) return;
    field.removeAttribute("maxlength");
    field.value = String(rd.result).replace(/^data:[^;,]*/, "data:audio/mpeg");
    inp.value = ""; /* so the old Storage upload is skipped */
    let note = $("adminCatSoundNote");
    if (!note) {
      note = document.createElement("div");
      note.id = "adminCatSoundNote";
      note.style.cssText = "margin-top:6px;font-size:12px;color:#6fd08c";
      field.parentNode.appendChild(note);
    }
    note.textContent = "✔ الصوت جاهز (" + Math.round(f.size / 1024) + "KB). اضغط حفظ القسم.";
    toast("تم تجهيز الصوت، اضغط حفظ", "success");
  };
  rd.onerror = () => toast("تعذّرت قراءة الملف", "error");
  rd.readAsDataURL(f);
}, true);

(function hookAdmin() {
  ensureSoundField();

  const origEdit = window.editCategory;
  if (typeof origEdit === "function") {
    window.editCategory = function (id) {
      const r = origEdit.apply(this, arguments);
      ensureSoundField();
      const f = $("adminCatSound");
      if (f) f.value = "";
      getDoc(doc(db, "categories", id))
        .then((snap) => { if (f && snap.exists()) f.value = snap.data().soundUrl || ""; })
        .catch(() => {});
      return r;
    };
  }

  const origReset = window.resetCategoryForm;
  if (typeof origReset === "function") {
    window.resetCategoryForm = function () {
      const r = origReset.apply(this, arguments);
      const f = $("adminCatSound");
      if (f) f.value = "";
      return r;
    };
  }
})();

function updateMuteBtn() {
  const b = $("wlMute");
  if (b) b.textContent = muted ? "🔇" : "🔊";
}

/* =====================================================================
   CHRISTMAS DECORATIONS  (all of it is switched by XMAS at the top)
   - candy-cane stripes + little gold stars on the wheel's dividers
   - a pine wreath with twinkling lights, baubles, holly and a bow
   - snow cap, hanging baubles, "Merry Christmas", falling snow,
     and a snowy strip with trees and gifts at the bottom of the card
   ===================================================================== */

const XP = 22;            /* how far the wreath reaches outside the wheel (px) */
let xBase = null;         /* cached pine needles + tinsel */
let xTw = 0;              /* twinkle step */
let xTimer = null;

function xRand(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* angle in degrees, clockwise from the top */
function xPol(c, r, deg) {
  const a = (deg * Math.PI) / 180;
  return [c + r * Math.sin(a), c - r * Math.cos(a)];
}

function xSkipTop(deg) {
  deg = ((deg % 360) + 360) % 360;
  return deg < 11 || deg > 349; /* keep the pointer clear */
}

function xStar(ctx, x, y, ro, ri, col) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? ri : ro;
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
  }
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();
}

/* candy-cane stripes on the white lines between the slices */
function xmasDividers(ctx, c, R, hub, seg, n) {
  if (n < 2) return;
  const r0 = hub + 5;
  const r1 = R - 1;
  const w = 5;
  for (let i = 0; i < n; i++) {
    const a = rot + i * seg;
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.rect(r0, -w / 2, r1 - r0, w);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = "#d7192b";
    for (let x = r0 - 8; x < r1; x += 9) {
      ctx.beginPath();
      ctx.moveTo(x, -w / 2);
      ctx.lineTo(x + 4, -w / 2);
      ctx.lineTo(x + 8, w / 2);
      ctx.lineTo(x + 4, w / 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(a);
    ctx.shadowColor = "rgba(255,210,90,.9)";
    ctx.shadowBlur = 6;
    xStar(ctx, R - 9, 0, 5.5, 2.3, "#ffde6e");
    ctx.restore();
  }
}

/* ---------- wreath ---------- */

function xBauble(ctx, x, y, r, col, dark) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.25, col);
  g.addColorStop(1, dark);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.fillStyle = "#e1b95f";
  ctx.fillRect(x - r * 0.32, y - r - 3, r * 0.64, 4);
}

function xLeaf(ctx, len, wid) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.3, -wid * 1.1, len * 0.55, -wid * 0.55);
  ctx.quadraticCurveTo(len * 0.8, -wid * 0.9, len, 0);
  ctx.quadraticCurveTo(len * 0.8, wid * 0.9, len * 0.55, wid * 0.55);
  ctx.quadraticCurveTo(len * 0.3, wid * 1.1, 0, 0);
  ctx.fillStyle = "#16693a";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.lineTo(len - 1, 0);
  ctx.strokeStyle = "#4fae6c";
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

function xHolly(ctx, x, y, rotDeg, sc) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rotDeg * Math.PI) / 180);
  for (let k = 0; k < 3; k++) {
    ctx.save();
    ctx.rotate(((k * 120 + 30) * Math.PI) / 180);
    xLeaf(ctx, 17 * sc, 6 * sc);
    ctx.restore();
  }
  [[-3, -1.5], [3, -1.5], [0, 3.5]].forEach(([bx, by]) => {
    ctx.beginPath();
    ctx.arc(bx * sc, by * sc, 3.6 * sc, 0, TAU);
    ctx.fillStyle = "#d4192a";
    ctx.fill();
    ctx.beginPath();
    ctx.arc((bx - 1.1) * sc, (by - 1.2) * sc, 1.1 * sc, 0, TAU);
    ctx.fillStyle = "rgba(255,200,200,.85)";
    ctx.fill();
  });
  ctx.restore();
}

function xBow(ctx, x, y, sc) {
  const red = "#cc1a2c";
  const dark = "#8d0c1b";
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  [-1, 1].forEach((s) => {
    ctx.beginPath(); /* loop */
    ctx.moveTo(0, 0);
    ctx.lineTo(s * 21, -13);
    ctx.lineTo(s * 24, 3);
    ctx.lineTo(s * 5, 4);
    ctx.closePath();
    ctx.fillStyle = red;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(s * 15, -7);
    ctx.lineTo(s * 17, 1);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.beginPath(); /* tail */
    ctx.moveTo(s * 2, 2);
    ctx.lineTo(s * 13, 22);
    ctx.lineTo(s * 7, 20);
    ctx.lineTo(s * 4, 24);
    ctx.lineTo(-s * 1, 4);
    ctx.closePath();
    ctx.fillStyle = red;
    ctx.fill();
  });
  ctx.beginPath();
  ctx.ellipse(0, 1, 4.5, 5, 0, 0, TAU);
  ctx.fillStyle = dark;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-0.8, 0, 2.6, 0, TAU);
  ctx.fillStyle = "#e6404f";
  ctx.fill();
  ctx.restore();
}

function xBuildBase(S, dpr) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = Math.round(S * dpr);
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const c = S / 2;
  const rIn = size / 2 + 1;
  const rOut = size / 2 + XP - 3;
  const rnd = xRand(7);
  const greens = ["#124a28", "#186034", "#22783e", "#0e3c22", "#2e8c48"];
  const count = Math.round(TAU * ((rIn + rOut) / 2) * 3.6);
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const deg = rnd() * 360;
    if (xSkipTop(deg)) continue;
    const [x, y] = xPol(c, rIn + rnd() * (rOut - rIn), deg);
    const a = rnd() * TAU;
    const l = 3 + rnd() * 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.strokeStyle = greens[Math.floor(rnd() * greens.length)];
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  /* gold tinsel */
  const rm = (rIn + rOut) / 2;
  ctx.strokeStyle = "rgba(240,200,110,.9)";
  ctx.lineWidth = 1;
  let open = false;
  ctx.beginPath();
  for (let d = 0; d <= 360; d += 0.5) {
    if (xSkipTop(d)) { open = false; continue; }
    const [x, y] = xPol(c, rm + 3 * Math.sin((d * 12 * Math.PI) / 180), d);
    if (!open) { ctx.moveTo(x, y); open = true; } else ctx.lineTo(x, y);
  }
  ctx.stroke();
  return cv;
}

function xDrawWreath() {
  const cv = $("wlxWreath");
  if (!cv || !xBase) return;
  const S = size + XP * 2;
  const dpr = cv.width / S;
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, S, S);
  ctx.drawImage(xBase, 0, 0, S, S);

  const c = S / 2;
  const rIn = size / 2 + 1;
  const rOut = size / 2 + XP - 3;
  const rm = (rIn + rOut) / 2;

  /* twinkling lights */
  const cols = ["#ff4a4a", "#ffd250", "#5ac8ff", "#78ff8c", "#ff78dc"];
  let k = 0;
  for (let d = 15; d <= 345; d += 10, k++) {
    const [x, y] = xPol(c, rm + 3 * Math.sin((d * 12 * Math.PI) / 180), d);
    const lit = (k + xTw) % 3 !== 0;
    ctx.beginPath();
    ctx.arc(x, y, 2.8, 0, TAU);
    ctx.fillStyle = cols[k % cols.length];
    ctx.globalAlpha = lit ? 1 : 0.45;
    if (lit) { ctx.shadowColor = cols[k % cols.length]; ctx.shadowBlur = 8; }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  /* baubles */
  [[45, "#d41e2e", "#6e0a14"], [135, "#e6af32", "#7a5210"], [225, "#e6af32", "#7a5210"],
   [315, "#d41e2e", "#6e0a14"], [90, "#2f78d2", "#0f2d5a"], [270, "#2f78d2", "#0f2d5a"]]
    .forEach(([d, col, dark]) => {
      const [x, y] = xPol(c, rm, d);
      xBauble(ctx, x, y, 6.5, col, dark);
    });

  /* holly */
  [68, 112, 248, 292].forEach((d) => {
    const [x, y] = xPol(c, rm, d);
    xHolly(ctx, x, y, d, 0.62);
  });

  /* bow at the bottom */
  const [bx, by] = xPol(c, rm, 180);
  xBow(ctx, bx, by - 2, 0.85);
}

function xmasSetup() {
  const stage = document.querySelector("#wlModal .wl-stage");
  if (!stage) return;
  let cv = $("wlxWreath");
  if (!cv) {
    cv = document.createElement("canvas");
    cv.id = "wlxWreath";
    cv.className = "wlx-wreath";
    cv.setAttribute("aria-hidden", "true");
    stage.insertBefore(cv, stage.firstChild);
  }
  const S = size + XP * 2;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  cv.width = cv.height = Math.round(S * dpr);
  cv.style.width = cv.style.height = S + "px";
  cv.style.left = cv.style.top = -XP + "px";
  xBase = xBuildBase(S, dpr);
  xDrawWreath();
  if (!xTimer) {
    xTimer = setInterval(() => { xTw = (xTw + 1) % 3; xDrawWreath(); }, 550);
  }
}

function xmasStop() {
  if (xTimer) { clearInterval(xTimer); xTimer = null; }
}

/* ---------- card decorations ---------- */

function xTreeSvg(x, base, h, col) {
  let s = "";
  for (let i = 0; i < 3; i++) {
    const tw = h * (0.5 - i * 0.11);
    const ty = base - h * (0.16 + i * 0.24);
    s += '<path d="M' + (x - tw) + " " + ty + " L" + (x + tw) + " " + ty + " L" + x + " " + (ty - h * 0.4) + 'Z" fill="' + col + '"/>';
    s += '<path d="M' + (x - tw) + " " + ty + " Q" + x + " " + (ty + 3) + " " + (x + tw) + " " + ty + '" stroke="#eef6ff" stroke-width="2.4" fill="none" stroke-linecap="round"/>';
  }
  s += '<rect x="' + (x - 3.5) + '" y="' + (base - h * 0.16) + '" width="7" height="' + h * 0.16 + '" fill="#6e4423"/>';
  const sy = base - h * 0.92;
  s += '<path d="M' + x + " " + (sy - 7) + " L" + (x + 2.2) + " " + (sy - 2) + " L" + (x + 7) + " " + (sy - 2) + " L" + (x + 3.2) + " " + (sy + 1.5) + " L" + (x + 4.6) + " " + (sy + 6.5) + " L" + x + " " + (sy + 3.5) + " L" + (x - 4.6) + " " + (sy + 6.5) + " L" + (x - 3.2) + " " + (sy + 1.5) + " L" + (x - 7) + " " + (sy - 2) + " L" + (x - 2.2) + " " + (sy - 2) + 'Z" fill="#ffd75a"/>';
  const dots = [[-0.18, 0.3, "#ff4a4a"], [0.2, 0.42, "#5ac8ff"], [-0.08, 0.55, "#ffd250"], [0.12, 0.66, "#ff78dc"], [-0.05, 0.78, "#78ff8c"]];
  dots.forEach(([dx, t, c], i) => {
    s += '<circle class="b" style="animation-delay:' + i * 0.25 + 's" cx="' + (x + dx * h * (1 - t)) + '" cy="' + (base - h * t) + '" r="2.4" fill="' + c + '"/>';
  });
  return s;
}

function xGiftSvg(x, base, w, h, col, rib) {
  const y = base - h;
  return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="1.5" fill="' + col + '"/>' +
    '<rect x="' + (x - 2) + '" y="' + (y - 6) + '" width="' + (w + 4) + '" height="7" rx="1.5" fill="' + col + '" style="filter:brightness(.8)"/>' +
    '<rect x="' + (x + w / 2 - 3) + '" y="' + (y - 6) + '" width="6" height="' + (h + 6) + '" fill="' + rib + '"/>' +
    '<ellipse cx="' + (x + w / 2 - 6) + '" cy="' + (y - 10) + '" rx="6" ry="4.5" fill="none" stroke="' + rib + '" stroke-width="2.6"/>' +
    '<ellipse cx="' + (x + w / 2 + 6) + '" cy="' + (y - 10) + '" rx="6" ry="4.5" fill="none" stroke="' + rib + '" stroke-width="2.6"/>';
}

function xFootSvg() {
  const cols = ["#ff4a4a", "#ffd250", "#5ac8ff", "#78ff8c", "#ff78dc"];
  /* string of lights in swoops */
  let wire = "M8 6";
  const bulbs = [];
  const swoops = 6;
  const sw = 384 / swoops;
  for (let i = 0; i < swoops; i++) {
    const x0 = 8 + i * sw;
    wire += " Q" + (x0 + sw / 2) + " 26 " + (x0 + sw) + " 6";
    [0.25, 0.5, 0.75].forEach((t) => {
      const x = x0 + sw * t;
      const y = (1 - t) * (1 - t) * 6 + 2 * (1 - t) * t * 26 + t * t * 6;
      bulbs.push([x, y]);
    });
  }
  let s = '<svg class="wlx-foot" viewBox="0 0 400 112" preserveAspectRatio="xMidYMax meet" aria-hidden="true">';
  s += '<path d="' + wire + '" stroke="#2c4a33" stroke-width="1.6" fill="none"/>';
  bulbs.forEach(([x, y], i) => {
    const c = cols[i % cols.length];
    s += '<rect x="' + (x - 2) + '" y="' + (y - 1) + '" width="4" height="3" fill="#777"/>';
    s += '<ellipse class="b" style="animation-delay:' + (i % 4) * 0.3 + "s;filter:drop-shadow(0 0 4px " + c + ')" cx="' + x + '" cy="' + (y + 6) + '" rx="3.2" ry="4.6" fill="' + c + '"/>';
  });
  /* snowy ground */
  s += '<path d="M0 98 Q50 88 100 95 T200 94 T300 96 T400 92 V112 H0Z" fill="#eaf3fb"/>';
  s += xTreeSvg(34, 98, 62, "#1d7a3e") + xTreeSvg(78, 98, 42, "#156332");
  s += xTreeSvg(366, 98, 62, "#1d7a3e") + xTreeSvg(322, 98, 42, "#156332");
  s += xGiftSvg(118, 99, 24, 19, "#c81e2d", "#f0c864") + xGiftSvg(148, 100, 18, 14, "#2f6fd0", "#f0c864");
  s += xGiftSvg(236, 100, 20, 16, "#e3ad34", "#c81e2d") + xGiftSvg(262, 99, 24, 19, "#1e7a46", "#f0c864");
  s += "</svg>";
  return s;
}

function xmasMount(card) {
  if (!card || card.classList.contains("is-xmas")) return;
  card.classList.add("is-xmas");

  /* snow cap with icicles along the top edge */
  let wave = "M0 0 H400 V13";
  for (let x = 400; x >= 0; x -= 4) {
    wave += " L" + x + " " + (13 + 3 * Math.sin(x / 9) + 2 * Math.sin(x / 23 + 1)).toFixed(1);
  }
  let cap = '<svg class="wlx-snowcap" viewBox="0 0 400 34" preserveAspectRatio="none" aria-hidden="true">' +
    '<path d="' + wave + 'Z" fill="#f4f9ff"/>';
  const rnd = xRand(3);
  for (let x = 22; x < 390; x += 17) {
    const l = 5 + rnd() * 13;
    cap += '<path d="M' + (x - 3) + " 11 L" + (x + 3) + " 11 L" + x + " " + (14 + l) + 'Z" fill="#dcebff" opacity=".9"/>';
  }
  cap += "</svg>";

  /* two baubles hanging under the snow */
  const hang = '<span class="wlx-hang" style="left:19%;height:16px;--c:#d41e2e" aria-hidden="true"></span>' +
    '<span class="wlx-hang" style="left:81%;height:24px;--c:#2f78d2" aria-hidden="true"></span>';

  /* falling snow (behind everything) */
  let snow = '<div class="wlx-snow" aria-hidden="true">';
  for (let i = 0; i < 20; i++) {
    snow += '<span style="left:' + (rnd() * 100).toFixed(1) + "%;font-size:" + (7 + rnd() * 9).toFixed(0) +
      "px;animation-duration:" + (7 + rnd() * 7).toFixed(1) + "s;animation-delay:-" + (rnd() * 12).toFixed(1) +
      "s;--dx:" + ((rnd() - 0.5) * 60).toFixed(0) + 'px">❄</span>';
  }
  snow += "</div>";

  card.insertAdjacentHTML("afterbegin", snow + cap + hang);

  const sub = card.querySelector(".wl-sub");
  if (sub) sub.insertAdjacentHTML("beforebegin", '<div class="wlx-greet"><i>★</i>Merry Christmas<i>★</i></div>');

  card.insertAdjacentHTML("beforeend", xFootSvg());
}


mountEntry();
