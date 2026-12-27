// شريط إعلانات المطاعم (فوق صفحة الأقسام، ولكل منطقة إعلاناتها)
import { getApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, doc, collection, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const db = getFirestore(getApp());
const adsDoc = doc(db, "settings", "ads");
const $ = (id) => document.getElementById(id);
const restaurants = () => (window.getLoadedRestaurants ? window.getLoadedRestaurants() : []) || [];
let ads = [];
let regions = [];
let tab = "dahye";
let catNames = {};
const catName = (id) => catNames[id] || id || "";
let lastTouch = 0;

const allRegions = () => [{ id: "dahye", name: "الضاحية" }, ...regions];

// ---------- الكارت فوق صفحة الأقسام ----------
const page = $("pageCategories");
const box = document.createElement("div");
box.style.cssText = "display:none;width:100%;margin:2px 0 16px";
const track = document.createElement("div");
track.dir = "ltr";
track.style.cssText = "display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:0;border:1px solid #19a99d;box-shadow:0 0 8px rgba(25,169,157,.5)";
box.append(track);
page.prepend(box);

const slideWidth = () => (track.firstElementChild ? track.firstElementChild.getBoundingClientRect().width : 0);
const current = () => (slideWidth() ? Math.round(track.scrollLeft / slideWidth()) : 0);

let size = 0;
let home = 0;
let touching = false;
let idle = 0;

// لما يوقف السكرول منرجع بهدوء عالنسخة اللي بالنص (نفس الصورة، ما حدا بيحس)
function recenter() {
  if (size < 2 || !slideWidth() || touching) return;
  // منرجع عالنص بس لما نقرّب من الأطراف
  const i = current();
  if (i >= size && i < track.children.length - size) return;
  const target = (home + (i % size)) * slideWidth();
  if (Math.abs(track.scrollLeft - target) > 1) track.scrollLeft = target;
}

function show() {
  const here = localStorage.getItem("currentRegion") || "dahye";
  const all = restaurants();
  const list = ads
    .filter((a) => (a.regions || ["dahye"]).includes(here))
    .map((a) => {
      const r = all.find((x) => x.id === a.restId);
      if (!r) return all.length ? null : a;
      return { restId: r.id, name: r.name, nameAr: a.nameAr || "", img: r.cover || r.logo || "" };
    })
    .filter(Boolean);
  box.style.display = list.length ? "block" : "none";
  track.innerHTML = "";
  // منكرّر اللائحة كتير مرات ومنبلّش بالنص، حتى يضل السكرول ماشي بالاتجاهين
  size = list.length;
  const copies = size > 1 ? Math.max(3, Math.ceil(60 / size) | 1) : 1;
  Array.from({ length: copies }, () => list).flat().forEach((ad) => {
    const slide = document.createElement("div");
    slide.style.cssText = "position:relative;flex:0 0 100%;height:170px;scroll-snap-align:start;scroll-snap-stop:always;cursor:pointer;background:#0a1020";
    slide.innerHTML = '<img alt="" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">' +
      '<div style="position:absolute;inset:0;background:linear-gradient(to right,rgba(0,0,0,.8),rgba(0,0,0,.45) 45%,transparent 75%)"></div>' +
      '<div dir="rtl" style="position:absolute;top:0;bottom:8px;left:14px;width:68%;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-end;gap:5px;line-height:1.25">' +
      '<div data-ar style="color:#e9c987;font-weight:800;font-size:24px"></div>' +
      '<div data-en dir="auto" style="color:#e9c987;font-weight:700;font-size:17px"></div>' +
      '<span style="background:#dcb978;color:#1c1408;font-weight:700;font-size:11px;padding:2px 12px;border-radius:20px">الأكثر مبيعاً ★</span>' +
      '<span style="margin-top:5px;border:1px solid #dcb978;color:#fff;font-weight:700;font-size:13px;padding:5px 18px;border-radius:20px;background:rgba(0,0,0,.35)">اطلب الآن ←</span></div>';
    slide.firstChild.src = ad.img;
    slide.querySelector("[data-ar]").textContent = ad.nameAr;
    slide.querySelector("[data-en]").textContent = ad.name;
    slide.onclick = (e) => {
      const r = restaurants().find((x) => x.id === ad.restId);
      if (r) window.openRestaurantProfile(r, e);
    };
    track.appendChild(slide);
  });
  stopSlide();
  home = size * Math.floor(copies / 2);
  track.scrollLeft = home * slideWidth();
  schedule(4000);
}

let frame = 0;
function stopSlide() {
  cancelAnimationFrame(frame);
  track.style.scrollSnapType = "x mandatory";
}

// سكرول ناعم للإعلان اللي بعدو
function slideTo(target) {
  const from = track.scrollLeft;
  const start = performance.now();
  track.style.scrollSnapType = "none";
  const step = (now) => {
    const t = Math.min(Math.max((now - start) / 800, 0), 1);
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    track.scrollLeft = from + (target - from) * eased;
    if (t < 1) frame = requestAnimationFrame(step);
    else { stopSlide(); recenter(); }
  };
  frame = requestAnimationFrame(step);
}

["touchstart", "touchmove", "touchend", "pointerdown", "wheel"].forEach((type) =>
  track.addEventListener(type, () => { lastTouch = Date.now(); stopSlide(); schedule(5000); }, { passive: true }));

const settle = () => {
  clearTimeout(idle);
  idle = setTimeout(() => { if (Date.now() - lastTouch > 100) recenter(); else settle(); }, 150);
};
track.addEventListener("scroll", settle, { passive: true });
track.addEventListener("touchstart", () => { touching = true; }, { passive: true });
["touchend", "touchcancel"].forEach((type) =>
  track.addEventListener(type, () => { touching = false; settle(); schedule(5000); }, { passive: true }));

// بيقلب لحاله كل 4 ثواني، وبعد السحب بالإيد بينطر 5 ثواني وبيكمّل
let timer = 0;
function schedule(delay) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const count = track.children.length;
    if (count > 1 && track.clientWidth && !touching) {
      if (current() >= count - 1) recenter();
      const next = current() + 1;
      // منحمّل صورة الإعلان الجايي قبل ما يوصل
      [track.children[next], track.children[next + 1]].forEach((el) => { if (el) el.firstChild.loading = "eager"; });
      slideTo(next * slideWidth());
    }
    schedule(4000);
  }, delay);
}
schedule(4000);

// كل ما نفتح صفحة الأقسام منعرض إعلانات المنطقة المختارة
let wasOpen = false;
new MutationObserver(() => {
  const open = page.classList.contains("active");
  if (open && !wasOpen) show();
  wasOpen = open;
}).observe(page, { attributes: true, attributeFilter: ["class"] });

// ---------- خانة الإعلانات بالأدمن ----------
const panel = document.createElement("section");
panel.className = "panel";
panel.innerHTML = `
  <h3 class="panel-title">الإعلانات</h3>
  <div class="upload-help-text" style="margin-bottom:10px">اختر المنطقة</div>
  <div id="adTabs" style="display:flex;flex-direction:column;gap:8px"></div>`;
document.querySelector("#pageAdmin .admin-col").appendChild(panel);

// صفحة اختيار المطاعم
const sheet = document.createElement("div");
sheet.style.cssText = "display:none;position:fixed;inset:0;z-index:400;background:var(--bg,#0a0d0c);color:var(--text,#f3f6f5);flex-direction:column;padding:12px";
sheet.innerHTML = `
  <div style="width:100%;max-width:600px;margin:0 auto;display:flex;flex-direction:column;height:100%;min-height:0">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px">
      <h3 id="adTitle" style="margin:0"></h3>
      <button type="button" class="btn btn-sm btn-ghost" id="adBack">رجوع</button>
    </div>
    <input class="field-control" id="adSearch" placeholder="ابحث عن مطعم أو قسم...">
    <div id="adCount" class="upload-help-text" style="margin:8px 0"></div>
    <div id="adList" style="flex:1;min-height:0;overflow-y:auto"></div>
    <button type="button" class="btn btn-primary btn-block" id="adOk" style="margin-top:10px">✔ تأكيد</button>
  </div>`;
document.body.appendChild(sheet);

const inRegion = (ad, region) => (ad.regions || ["dahye"]).includes(region);
let picked = new Set();
let order = [];
let arNames = {};

function renderTabs() {
  $("adTabs").innerHTML = "";
  allRegions().forEach((g) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-ghost btn-block";
    b.textContent = g.name + " (" + ads.filter((a) => inRegion(a, g.id)).length + " إعلان)";
    b.onclick = () => openSheet(g);
    $("adTabs").appendChild(b);
  });
}

function openSheet(region) {
  if (!restaurants().length) return window.showToast("المطاعم بعدها عم تحمّل، جرّب بعد شوي", "error");
  tab = region.id;
  picked = new Set(ads.filter((a) => inRegion(a, tab)).map((a) => a.restId));
  arNames = Object.fromEntries(ads.map((a) => [a.restId, a.nameAr || ""]));
  // المعلّمين أولاً
  order = restaurants().slice().sort((a, b) =>
    picked.has(b.id) - picked.has(a.id) ||
    catName(a.category).localeCompare(catName(b.category)) ||
    String(a.name).localeCompare(String(b.name)));
  $("adTitle").textContent = "إعلانات " + region.name;
  $("adSearch").value = "";
  sheet.style.display = "flex";
  document.body.style.overflow = "hidden";
  renderList();
  $("adList").scrollTop = 0;
}

function closeSheet() {
  sheet.style.display = "none";
  document.body.style.overflow = "";
}

function renderCount() {
  $("adCount").textContent = "عدد المعلّمين: " + picked.size;
}

function renderList() {
  const word = $("adSearch").value.trim().toLowerCase();
  $("adList").innerHTML = "";
  order.forEach((r) => {
    if (!(r.name + " " + catName(r.category)).toLowerCase().includes(word)) return;
    const label = document.createElement("label");
    label.style.cssText = "display:flex;align-items:center;gap:12px;padding:12px 4px;cursor:pointer;border-bottom:1px solid rgba(128,128,128,.25)";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.style.cssText = "width:22px;height:22px;flex:none";
    input.checked = picked.has(r.id);
    const ar = document.createElement("input");
    ar.className = "field-control";
    ar.placeholder = "اسم المطعم بالعربي";
    ar.style.cssText = "margin:6px 0 10px";
    ar.value = arNames[r.id] || "";
    ar.hidden = !input.checked;
    ar.oninput = () => { arNames[r.id] = ar.value; };
    input.onchange = () => {
      ar.hidden = !input.checked;
      if (input.checked) picked.add(r.id); else picked.delete(r.id);
      renderCount();
    };
    const name = document.createElement("span");
    name.style.flex = "1";
    name.textContent = r.name;
    const cat = document.createElement("small");
    cat.style.opacity = ".6";
    cat.textContent = catName(r.category);
    label.append(input, name, cat);
    $("adList").append(label, ar);
  });
  renderCount();
}

$("adSearch").oninput = renderList;
$("adBack").onclick = closeSheet;

$("adOk").onclick = async () => {
  const byId = new Map(ads.map((a) => [a.restId, a]));
  order.forEach((r) => {
    const old = byId.get(r.id);
    const where = new Set(old ? old.regions || ["dahye"] : []);
    if (picked.has(r.id)) where.add(tab); else where.delete(tab);
    if (where.size) byId.set(r.id, { restId: r.id, name: r.name, nameAr: (arNames[r.id] || "").trim(), img: r.cover || r.logo || "", regions: [...where] });
    else byId.delete(r.id);
  });
  $("adOk").disabled = true;
  try {
    await setDoc(adsDoc, { items: [...byId.values()] });
    closeSheet();
    window.showToast("تم حفظ الإعلانات", "success");
  } catch (e) {
    window.showToast("ما انحفظ: " + e.message, "error");
  }
  $("adOk").disabled = false;
};

renderTabs();

onSnapshot(collection(db, "categories"), (snap) => {
  catNames = {};
  snap.docs.forEach((d) => { catNames[d.id] = d.data().nameAr || d.data().nameEn; });
});

onSnapshot(collection(db, "regions"), (snap) => {
  regions = snap.docs.map((d) => ({ id: d.id, name: d.data().name }));
  renderTabs();
});

onSnapshot(adsDoc, (snap) => {
  ads = (snap.exists() && snap.data().items) || [];
  renderTabs();
  show();
});
