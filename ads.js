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
box.style.cssText = "display:none;margin-bottom:14px";
const track = document.createElement("div");
track.dir = "ltr";
track.style.cssText = "display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:16px";
const dots = document.createElement("div");
dots.dir = "ltr";
dots.style.cssText = "display:flex;justify-content:center;gap:5px;margin-top:8px";
box.append(track, dots);
page.prepend(box);

const current = () => (track.clientWidth ? Math.round(track.scrollLeft / track.clientWidth) : 0);

function paintDots() {
  [...dots.children].forEach((d, i) => {
    d.style.width = i === current() ? "16px" : "6px";
    d.style.opacity = i === current() ? "1" : ".4";
  });
}

function show() {
  const here = localStorage.getItem("currentRegion") || "dahye";
  const all = restaurants();
  const list = ads
    .filter((a) => (a.regions || ["dahye"]).includes(here))
    .map((a) => {
      const r = all.find((x) => x.id === a.restId);
      if (!r) return all.length ? null : a;
      return { restId: r.id, name: r.name, img: r.cover || r.logo || "" };
    })
    .filter(Boolean);
  box.style.display = list.length ? "block" : "none";
  track.innerHTML = "";
  dots.innerHTML = "";
  list.forEach((ad) => {
    const slide = document.createElement("div");
    slide.style.cssText = "position:relative;flex:0 0 100%;height:120px;scroll-snap-align:start;scroll-snap-stop:always;cursor:pointer;background:#0a1020";
    slide.innerHTML = '<img alt="" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">' +
      '<div dir="auto" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 14px;background:rgba(0,0,0,.4);color:#fff;font-weight:800;font-size:22px"></div>';
    slide.firstChild.src = ad.img;
    slide.lastChild.textContent = ad.name;
    slide.onclick = (e) => {
      const r = restaurants().find((x) => x.id === ad.restId);
      if (r) window.openRestaurantProfile(r, e);
    };
    track.appendChild(slide);
    if (list.length > 1 && list.length <= 10) {
      const dot = document.createElement("span");
      dot.style.cssText = "height:6px;border-radius:3px;background:currentColor;transition:width .3s";
      dots.appendChild(dot);
    }
  });
  track.scrollLeft = 0;
  paintDots();
}

track.addEventListener("scroll", paintDots, { passive: true });
["touchstart", "touchmove", "touchend", "pointerdown", "wheel"].forEach((type) =>
  track.addEventListener(type, () => { lastTouch = Date.now(); }, { passive: true }));

// بيقلب لحاله كل 4 ثواني، وبيوقف شوي إذا الزبون سحب بإيده
setInterval(() => {
  const count = track.children.length;
  if (count < 2 || !track.clientWidth || Date.now() - lastTouch < 5000) return;
  const next = (current() + 1) % count;
  track.scrollTo({ left: next * track.clientWidth, behavior: next ? "smooth" : "auto" });
}, 4000);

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
  <div id="adTabs" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px"></div>
  <input class="field-control" id="adSearch" placeholder="ابحث عن مطعم أو قسم...">
  <div id="adCount" class="upload-help-text" style="margin:8px 0"></div>
  <div id="adList" style="max-height:380px;overflow-y:auto"></div>`;
document.querySelector("#pageAdmin .admin-col").appendChild(panel);

const isOn = (id) => ads.some((a) => a.restId === id && (a.regions || ["dahye"]).includes(tab));
let order = [];
let orderKey = "";

function renderTabs() {
  $("adTabs").innerHTML = "";
  allRegions().forEach((g) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-sm " + (g.id === tab ? "btn-primary" : "btn-ghost");
    b.textContent = g.name;
    b.onclick = () => { tab = g.id; orderKey = ""; renderTabs(); renderList(); };
    $("adTabs").appendChild(b);
  });
}

function renderList() {
  const all = restaurants();
  const key = tab + "|" + all.length + "|" + ads.length + (orderKey ? "" : "|new");
  // الترتيب (المعلّمين أولاً) بيتغيّر بس لما تبدّل المنطقة، حتى ما تنط الأسامي وإنت عم تعلّم
  if (!orderKey || orderKey.split("|")[1] !== String(all.length)) {
    order = all.slice().sort((a, b) =>
      isOn(b.id) - isOn(a.id) ||
      catName(a.category).localeCompare(catName(b.category)) ||
      String(a.name).localeCompare(String(b.name))).map((r) => r.id);
    orderKey = key;
  }
  const word = $("adSearch").value.trim().toLowerCase();
  const list = $("adList");
  const top = list.scrollTop;
  list.innerHTML = "";
  order.forEach((id) => {
    const r = all.find((x) => x.id === id);
    if (!r || !(r.name + " " + catName(r.category)).toLowerCase().includes(word)) return;
    const label = document.createElement("label");
    label.style.cssText = "display:flex;align-items:center;gap:10px;padding:10px 4px;cursor:pointer;border-bottom:1px solid rgba(128,128,128,.2)";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.style.cssText = "width:20px;height:20px;flex:none";
    input.checked = isOn(r.id);
    input.onchange = () => toggle(r, input.checked);
    const name = document.createElement("span");
    name.style.flex = "1";
    name.textContent = r.name;
    const cat = document.createElement("small");
    cat.style.opacity = ".6";
    cat.textContent = catName(r.category);
    label.append(input, name, cat);
    list.appendChild(label);
  });
  list.scrollTop = top;
  $("adCount").textContent = "عدد الإعلانات بهالمنطقة: " + all.filter((r) => isOn(r.id)).length;
}

async function toggle(r, on) {
  const before = ads;
  const old = ads.find((a) => a.restId === r.id);
  const where = new Set(old ? old.regions || ["dahye"] : []);
  if (on) where.add(tab); else where.delete(tab);
  const item = { restId: r.id, name: r.name, img: r.cover || r.logo || "", regions: [...where] };
  ads = ads.filter((a) => a.restId !== r.id);
  if (where.size) ads.push(item);
  renderList();
  try {
    await setDoc(adsDoc, { items: ads });
  } catch (e) {
    ads = before;
    renderList();
    window.showToast("ما انحفظ: " + e.message, "error");
  }
}

$("adSearch").oninput = renderList;

// إذا المطاعم تأخرت لتحمّل أو فتحنا صفحة الأدمن، منجدّد اللائحة
let seenCount = -1;
function refreshAdmin() {
  if (restaurants().length === seenCount) return;
  seenCount = restaurants().length;
  renderList();
}
setInterval(refreshAdmin, 1000);
new MutationObserver(() => {
  if ($("pageAdmin").classList.contains("active")) { orderKey = ""; renderList(); }
}).observe($("pageAdmin"), { attributes: true, attributeFilter: ["class"] });

renderTabs();
renderList();

onSnapshot(collection(db, "categories"), (snap) => {
  catNames = {};
  snap.docs.forEach((d) => { catNames[d.id] = d.data().nameAr || d.data().nameEn; });
  orderKey = "";
  renderList();
});

onSnapshot(collection(db, "regions"), (snap) => {
  regions = snap.docs.map((d) => ({ id: d.id, name: d.data().name }));
  renderTabs();
});

onSnapshot(adsDoc, (snap) => {
  ads = (snap.exists() && snap.data().items) || [];
  renderList();
  show();
});
