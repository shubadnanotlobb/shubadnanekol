// شريط إعلانات المطاعم (فوق صفحة الأقسام، ولكل منطقة إعلاناتها)
import { getApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, doc, collection, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js";

const db = getFirestore(getApp());
const adsDoc = doc(db, "settings", "ads");
const storage = getStorage(getApp());
const $ = (id) => document.getElementById(id);
const restaurants = () => (window.getLoadedRestaurants ? window.getLoadedRestaurants() : []) || [];
let ads = [];
let regions = [];
let editId = "";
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
  const list = ads.filter((a) => (a.regions || ["dahye"]).includes(here));
  box.style.display = list.length ? "block" : "none";
  track.innerHTML = "";
  dots.innerHTML = "";
  list.forEach((ad) => {
    const slide = document.createElement("div");
    slide.style.cssText = "position:relative;flex:0 0 100%;height:120px;scroll-snap-align:start;scroll-snap-stop:always;cursor:pointer;background:#0a1020";
    slide.innerHTML = '<img alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">' +
      '<div dir="auto" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 14px;background:rgba(0,0,0,.4);color:#fff;font-weight:800;font-size:22px"></div>';
    slide.firstChild.src = ad.img;
    slide.lastChild.textContent = ad.name;
    slide.onclick = (e) => {
      const r = restaurants().find((x) => x.id === ad.restId);
      if (r) window.openRestaurantProfile(r, e);
    };
    track.appendChild(slide);
    if (list.length > 1) {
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
  track.scrollTo({ left: ((current() + 1) % count) * track.clientWidth, behavior: "smooth" });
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
  <select class="field-control" id="adRest"></select>
  <div class="upload-help-text">وين بدو يبين الإعلان؟</div>
  <div id="adRegions" style="display:flex;flex-wrap:wrap;gap:14px;margin:8px 0 14px"></div>
  <div class="upload-help-text">صورة الإعلان (اختياري، وإلا منستعمل غلاف المطعم)</div>
  <input type="file" id="adFile" accept="image/*">
  <button class="btn btn-primary btn-block" type="button" id="adAdd" style="margin:12px 0">حفظ الإعلان</button>
  <div id="adList" class="admin-list"></div>`;
document.querySelector("#pageAdmin .admin-col").appendChild(panel);

const checked = () => [...$("adRegions").querySelectorAll("input:checked")].map((c) => c.value);

function renderChecks(selected = checked()) {
  $("adRegions").innerHTML = "";
  allRegions().forEach((g) => {
    const label = document.createElement("label");
    label.style.cssText = "display:flex;align-items:center;gap:6px;cursor:pointer";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = g.id;
    input.checked = selected.includes(g.id);
    label.append(input, g.name);
    $("adRegions").appendChild(label);
  });
}

function fillSelect() {
  const chosen = $("adRest").value;
  $("adRest").innerHTML = "";
  $("adRest").add(new Option("اختر مطعم", ""));
  restaurants().slice()
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .forEach((r) => $("adRest").add(new Option(r.name, r.id)));
  $("adRest").value = chosen;
}
$("adRest").onpointerdown = $("adRest").onfocus = () => {
  if ($("adRest").options.length !== restaurants().length + 1) fillSelect();
};

function renderList() {
  $("adList").innerHTML = "";
  ads.forEach((ad) => {
    const row = document.createElement("div");
    row.className = "admin-row";
    row.innerHTML = '<div class="admin-row-main"></div>' +
      '<button type="button" class="btn btn-sm btn-ghost">تعديل</button>' +
      '<button type="button" class="btn btn-sm btn-danger">حذف</button>';
    const places = allRegions().filter((g) => (ad.regions || ["dahye"]).includes(g.id)).map((g) => g.name);
    row.firstChild.textContent = ad.name + " (" + places.join("، ") + ")";
    const [edit, del] = row.querySelectorAll("button");
    edit.onclick = () => {
      editId = ad.restId;
      fillSelect();
      $("adRest").value = ad.restId;
      renderChecks(ad.regions || ["dahye"]);
    };
    del.onclick = async () => {
      if (await window.showConfirm("حذف إعلان " + ad.name + "؟")) {
        await setDoc(adsDoc, { items: ads.filter((a) => a.restId !== ad.restId) });
      }
    };
    $("adList").appendChild(row);
  });
}

$("adAdd").onclick = async () => {
  const r = restaurants().find((x) => x.id === $("adRest").value);
  const where = checked();
  if (!r) return window.showToast("اختر مطعم أولاً", "error");
  if (!where.length) return window.showToast("اختر منطقة وحدة على الأقل", "error");
  const file = $("adFile").files[0];
  $("adAdd").disabled = true;
  try {
    const old = ads.find((a) => a.restId === r.id);
    let img = (old && old.img) || r.cover || r.logo || "";
    if (file) {
      const fileRef = ref(storage, "restaurant-images/ads/cover/" + Date.now());
      await uploadBytes(fileRef, file, { contentType: file.type });
      img = await getDownloadURL(fileRef);
    }
    const item = { restId: r.id, name: r.name, img, regions: where };
    const items = old ? ads.map((a) => (a.restId === r.id ? item : a)) : [...ads, item];
    await setDoc(adsDoc, { items: items.filter((a) => a.restId === r.id || a.restId !== editId) });
    editId = "";
    $("adFile").value = $("adRest").value = "";
    renderChecks([]);
    window.showToast("تم حفظ الإعلان", "success");
  } catch (e) {
    window.showToast("ما انحفظ: " + e.message, "error");
  }
  $("adAdd").disabled = false;
};

fillSelect();
renderChecks([]);

onSnapshot(collection(db, "regions"), (snap) => {
  regions = snap.docs.map((d) => ({ id: d.id, name: d.data().name }));
  renderChecks();
  renderList();
});

onSnapshot(adsDoc, (snap) => {
  ads = (snap.exists() && snap.data().items) || [];
  renderList();
  show();
});
