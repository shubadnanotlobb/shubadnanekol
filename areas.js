// الضيع والأحياء جوا كل منطقة (سهم حد البحث بصفحة الأقسام)
import { getApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, doc, collection, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const db = getFirestore(getApp());
const areasDoc = doc(db, "settings", "areas");
const $ = (id) => document.getElementById(id);
const restaurants = () => (window.getLoadedRestaurants ? window.getLoadedRestaurants() : []) || [];
let areas = [];
let regions = [];

const here = () => localStorage.getItem("currentRegion") || "dahye";
const inRegion = (r, region) => (r.region || "dahye") === region;
const allRegions = () => [{ id: "dahye", name: "الضاحية" }, ...regions];

// script.js بيسأل: هالمطعم تابع لهالضيعة؟
window.inArea = (restId, filter) =>
  areas.some((a) => "area:" + a.id === filter && a.rests.includes(restId));

function el(tag, css, text) {
  const node = document.createElement(tag);
  if (css) node.style.cssText = css;
  if (text) node.textContent = text;
  return node;
}

function button(text, className, onclick) {
  const b = el("button", "", text);
  b.type = "button";
  b.className = "btn btn-sm " + className;
  b.onclick = onclick;
  return b;
}

// ---------- السهم واللائحة بصفحة الأقسام ----------
const page = $("pageCategories");
const search = $("categoriesSearchInput").closest(".search-field");
const margins = getComputedStyle(search);
const row = el("div", "display:flex;gap:8px;align-items:stretch;margin:" + margins.marginTop + " 0 " + margins.marginBottom);
search.before(row);
row.append(search);
search.style.flex = "1";
search.style.minWidth = "0";
search.style.margin = "0";

const arrow = el("button", "display:none;flex:0 0 52px;align-items:center;justify-content:center;border:1px solid #19a99d;border-radius:14px;background:var(--surface);color:var(--text);font-size:18px;cursor:pointer", "▼");
arrow.type = "button";
arrow.setAttribute("aria-label", "اختر الضيعة");
row.append(arrow);

const menu = el("div", "display:none;max-height:240px;overflow-y:auto;overscroll-behavior:contain;margin-bottom:14px;border:1px solid var(--line-strong);border-radius:14px;background:var(--surface)");
row.after(menu);

function closeMenu() {
  menu.style.display = "none";
  arrow.textContent = "▼";
}

arrow.onclick = () => {
  const open = menu.style.display === "none";
  menu.style.display = open ? "block" : "none";
  arrow.textContent = open ? "▲" : "▼";
};

function openArea(a, event) {
  closeMenu();
  const card = a.region === "dahye"
    ? document.querySelector("#pageHome .home-top .region-card img")
    : document.querySelector('#pageHome .region-card[data-region="' + a.region + '"] img');
  window.openRestaurantsByCategory("area:" + a.id, a.name, card ? card.src : "", event);
}

function renderMenu() {
  const list = areas.filter((a) => a.region === here());
  arrow.style.display = list.length ? "flex" : "none";
  menu.innerHTML = "";
  list.forEach((a) => {
    const item = el("button", "display:block;width:100%;text-align:right;padding:13px 16px;border:0;border-bottom:1px solid var(--line);background:none;color:var(--text);font:inherit;cursor:pointer", a.name);
    item.type = "button";
    item.onclick = (e) => openArea(a, e);
    menu.append(item);
  });
  if (!list.length) closeMenu();
}

new MutationObserver(() => {
  if (page.classList.contains("active")) renderMenu();
  else closeMenu();
}).observe(page, { attributes: true, attributeFilter: ["class"] });

// عنوان صفحة المطاعم: "المنطقة المختارة" بدل "القسم المختار"
const listPage = $("pageRestaurants");
const isAreaList = () => (localStorage.getItem("currentCategoryFilter") || "").startsWith("area:");
new MutationObserver(() => {
  const label = listPage.querySelector(".cat-strip-label");
  const text = isAreaList() ? "المنطقة المختارة" : "القسم المختار";
  if (label && label.textContent !== text) label.textContent = text;
}).observe(listPage, { attributes: true, attributeFilter: ["class"] });

// ---------- خانة الضيع بالأدمن ----------
const panel = el("section");
panel.className = "panel";
panel.innerHTML = '<h3 class="panel-title">الضيع والأحياء</h3><div class="upload-help-text" style="margin-bottom:10px">اختر المنطقة</div>';
const regionButtons = el("div", "display:flex;flex-direction:column;gap:8px");
panel.append(regionButtons);
document.querySelector("#pageAdmin .admin-col").appendChild(panel);

const sheet = el("div", "display:none;position:fixed;inset:0;z-index:400;background:var(--bg,#0a0d0c);color:var(--text,#f3f6f5);flex-direction:column;padding:12px");
const inner = el("div", "width:100%;max-width:600px;margin:0 auto;display:flex;flex-direction:column;height:100%;min-height:0");
sheet.append(inner);
document.body.append(sheet);

let view = null; // { region, areaId, picked }

function closeSheet() {
  view = null;
  sheet.style.display = "none";
  document.body.style.overflow = "";
}

function header(title, back) {
  const bar = el("div", "display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px");
  bar.append(el("h3", "margin:0", title), button("رجوع", "btn-ghost", back));
  return bar;
}

async function save(next) {
  try {
    await setDoc(areasDoc, { list: next });
    return true;
  } catch (e) {
    window.showToast("ما انحفظ: " + e.message, "error");
    return false;
  }
}

// قائمة ضيع المنطقة
function showAreas(region) {
  view = { region };
  inner.innerHTML = "";
  sheet.style.display = "flex";
  document.body.style.overflow = "hidden";

  const name = el("input", "flex:1;min-width:0");
  name.className = "field-control";
  name.placeholder = "اسم الضيعة، مثال: القصيبة";
  const add = button("إضافة", "btn-primary", async () => {
    const value = name.value.trim();
    if (!value) return;
    await save([...areas, { id: Date.now().toString(36), region: region.id, name: value, rests: [] }]);
  });
  const form = el("div", "display:flex;gap:8px;margin-bottom:12px");
  form.append(name, add);

  const list = el("div", "flex:1;min-height:0;overflow-y:auto");
  view.draw = () => {
    name.value = "";
    list.innerHTML = "";
    areas.filter((a) => a.region === region.id).forEach((a) => {
      const line = el("div", "display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid rgba(128,128,128,.25)");
      line.append(
        el("span", "flex:1", a.name + " (" + a.rests.length + ")"),
        button("المطاعم", "btn-primary", () => showPicker(region, a)),
        button("حذف", "btn-danger", async () => {
          sheet.style.zIndex = "40"; // حتى يبين سؤال التأكيد
          const yes = await window.showConfirm("حذف " + a.name + "؟");
          sheet.style.zIndex = "400";
          if (yes) await save(areas.filter((x) => x.id !== a.id));
        })
      );
      list.append(line);
    });
  };
  inner.append(header("ضيع " + region.name, closeSheet), form, list);
  view.draw();
}

// اختيار مطاعم الضيعة
function showPicker(region, area) {
  const all = restaurants().filter((r) => inRegion(r, region.id));
  if (!all.length) return window.showToast("ما في مطاعم بهالمنطقة بعد", "error");
  const picked = new Set(area.rests);
  view = { region };
  inner.innerHTML = "";

  const find = el("input");
  find.className = "field-control";
  find.placeholder = "ابحث عن مطعم...";
  const list = el("div", "flex:1;min-height:0;overflow-y:auto;margin-top:8px");
  const draw = () => {
    list.innerHTML = "";
    all.slice()
      .sort((a, b) => area.rests.includes(b.id) - area.rests.includes(a.id) || String(a.name).localeCompare(String(b.name)))
      .filter((r) => String(r.name).toLowerCase().includes(find.value.trim().toLowerCase()))
      .forEach((r) => {
        const label = el("label", "display:flex;align-items:center;gap:12px;padding:12px 4px;cursor:pointer;border-bottom:1px solid rgba(128,128,128,.25)");
        const box = el("input", "width:22px;height:22px;flex:none");
        box.type = "checkbox";
        box.checked = picked.has(r.id);
        box.onchange = () => (box.checked ? picked.add(r.id) : picked.delete(r.id));
        label.append(box, el("span", "flex:1", r.name));
        list.append(label);
      });
  };
  find.oninput = draw;

  const ok = button("✔ تأكيد", "btn-primary btn-block", async () => {
    ok.disabled = true;
    const done = await save(areas.map((a) => (a.id === area.id ? { ...a, rests: [...picked] } : a)));
    ok.disabled = false;
    if (done) { window.showToast("تم الحفظ", "success"); showAreas(region); }
  });
  ok.style.marginTop = "10px";

  inner.append(header("مطاعم " + area.name, () => showAreas(region)), find, list, ok);
  draw();
}

function renderRegions() {
  regionButtons.innerHTML = "";
  allRegions().forEach((g) => {
    const count = areas.filter((a) => a.region === g.id).length;
    const b = button(g.name + " (" + count + " ضيعة)", "btn-ghost btn-block", () => showAreas(g));
    regionButtons.append(b);
  });
}

renderRegions();

onSnapshot(collection(db, "regions"), (snap) => {
  regions = snap.docs.map((d) => ({ id: d.id, name: d.data().name }));
  renderRegions();
});

onSnapshot(areasDoc, (snap) => {
  areas = (snap.exists() && snap.data().list) || [];
  renderRegions();
  renderMenu();
  if (view && view.draw) view.draw();
  // إذا فتحنا صفحة ضيعة قبل ما توصل المعلومات، منعيد عرض المطاعم
  if (listPage.classList.contains("active") && isAreaList() && window.filterRestaurants) window.filterRestaurants();
});
