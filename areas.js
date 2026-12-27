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

// نفس المطعم بكذا قسم بيتعدّ مرة وحدة (حسب الاسم)
const nameKey = (r) => String(r.name || "").trim().replace(/\s+/g, " ").toLowerCase();
function groups(list) {
  const map = new Map();
  list.forEach((r) => {
    if (!map.has(nameKey(r))) map.set(nameKey(r), []);
    map.get(nameKey(r)).push(r);
  });
  return [...map.values()];
}
const areaGroups = (a) =>
  groups(restaurants().filter((r) => inRegion(r, a.region))).filter((g) => g.some((r) => a.rests.includes(r.id)));

const PIN = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a8 8 0 0 0-8 8c0 5.4 7 11.5 7.3 11.8a1 1 0 0 0 1.4 0C13 21.5 20 15.4 20 10a8 8 0 0 0-8-8zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6z"/></svg>';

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

// اللائحة بتطفو تحت السهم، فوق الصفحة
row.style.position = "relative";
const menu = el("div", "display:none;position:absolute;top:calc(100% + 6px);left:0;z-index:30;width:230px;max-height:340px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;background:#000;border:1px solid #19a99d;border-radius:14px;box-shadow:0 10px 26px rgba(0,0,0,.7)");
row.append(menu);

// مطاعم الضيعة بتبين مطرح الأقسام بنفس الصفحة
const holder = el("div", "display:none");
const bar = el("div", "display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px");
const barTitle = el("h2", "margin:0;font-size:19px;display:flex;align-items:center;gap:8px");
const emptyNote = el("div", "display:none;padding:30px 0;text-align:center;opacity:.7", "ما في مطاعم بهالمنطقة بعد.");
row.after(holder);

const listBox = $("restaurantsListContainer");
const listHome = listBox.parentNode;
let selected = null; // الضيعة المختارة
let hidden = [];

// بيرجّع كل شي متل ما كان
function restore() {
  window.areaFilter = null;
  if (listBox.parentNode === holder) listHome.append(listBox);
  hidden.forEach(([node, display]) => { node.style.display = display; });
  hidden = [];
  holder.style.display = "none";
}

function showSelected() {
  restore();
  const a = selected && areas.find((x) => x.id === selected && x.region === here());
  if (!a) { selected = null; return; }
  for (let node = holder.nextElementSibling; node; node = node.nextElementSibling) {
    hidden.push([node, node.style.display]);
    node.style.display = "none";
  }
  holder.style.display = "block";
  barTitle.innerHTML = '<span style="color:#22c0b3;display:flex">' + PIN + '</span>';
  barTitle.append(a.name);
  const ids = new Set(areaGroups(a).map((g) => g[0].id));
  emptyNote.style.display = ids.size ? "none" : "block";
  if (!ids.size) return;
  window.areaFilter = (id) => ids.has(id);
  holder.append(listBox);
  const find = $("restaurantsSearchInput");
  if (find) find.value = "";
  window.filterRestaurants();
}

bar.append(barTitle, button("كل الأقسام ✕", "btn-ghost", () => { selected = null; restore(); }));
holder.append(bar, emptyNote);
$("categoriesSearchInput").addEventListener("input", () => { if (selected) { selected = null; restore(); } });

function closeMenu() {
  menu.style.display = "none";
  arrow.textContent = "▼";
}

arrow.onclick = () => {
  const open = menu.style.display === "none";
  menu.style.display = open ? "block" : "none";
  if (open) renderMenu();
  arrow.textContent = open ? "▲" : "▼";
};

function renderMenu() {
  const list = areas.filter((a) => a.region === here());
  arrow.style.display = list.length ? "flex" : "none";
  menu.innerHTML = "";
  menu.append(el("div", "position:sticky;top:0;z-index:1;padding:14px;text-align:center;font-size:16px;font-weight:700;color:#04100f;background:#19a99d", "اختر المنطقة"));
  list.forEach((a, i) => {
    const item = el("button", "display:flex;align-items:center;gap:10px;width:100%;min-height:58px;padding:10px 14px;border:0;background:none;color:#fff;font:inherit;font-size:16px;font-weight:600;line-height:1.4;text-align:right;cursor:pointer");
    item.type = "button";
    if (i) item.style.borderTop = "1px solid #262c2b";
    const pin = el("span", "display:flex;flex:none;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;background:rgba(25,169,157,.18);color:#22c0b3");
    pin.innerHTML = PIN;
    item.append(pin, el("span", "flex:1", a.name), el("span", "flex:none;min-width:26px;padding:2px 8px;border-radius:20px;background:#1f2726;color:#a6b0ad;font-size:12px;text-align:center", String(areaGroups(a).length)));
    item.onclick = () => { closeMenu(); selected = a.id; showSelected(); };
    menu.append(item);
  });
  if (!list.length) closeMenu();
}

new MutationObserver(() => {
  if (page.classList.contains("active")) { renderMenu(); showSelected(); }
  else {
    closeMenu();
    restore();
    if ($("pageHome").classList.contains("active")) selected = null;
  }
}).observe(page, { attributes: true, attributeFilter: ["class"] });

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
        el("span", "flex:1", a.name + " (" + areaGroups(a).length + ")"),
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
  const same = new Map(groups(all).map((g) => [nameKey(g[0]), g.map((r) => r.id)]));
  const isIn = (r, set) => same.get(nameKey(r)).some((id) => set.has(id));
  const picked = new Set(area.rests);
  view = { region };
  inner.innerHTML = "";

  const find = el("input");
  find.className = "field-control";
  find.placeholder = "ابحث عن مطعم...";
  const list = el("div", "flex:1;min-height:0;overflow-y:auto;margin-top:8px");
  const draw = () => {
    list.innerHTML = "";
    const saved = new Set(area.rests);
    groups(all).map((g) => g[0])
      .sort((a, b) => isIn(b, saved) - isIn(a, saved) || String(a.name).localeCompare(String(b.name)))
      .filter((r) => String(r.name).toLowerCase().includes(find.value.trim().toLowerCase()))
      .forEach((r) => {
        const label = el("label", "display:flex;align-items:center;gap:12px;padding:12px 4px;cursor:pointer;border-bottom:1px solid rgba(128,128,128,.25)");
        const box = el("input", "width:22px;height:22px;flex:none");
        box.type = "checkbox";
        box.checked = isIn(r, picked);
        box.onchange = () => same.get(nameKey(r)).forEach((id) => (box.checked ? picked.add(id) : picked.delete(id)));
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
  if (page.classList.contains("active")) showSelected();
});

// فوق صفحة الأقسام: اسم المنطقة اللي كبستها بدل "الأقسام"
const appTitle = $("headerTitleText");
new MutationObserver(() => {
  if (!appTitle || !page.classList.contains("active")) return;
  const id = localStorage.getItem("currentRegion") || "";
  if (!id || id === "dahye") appTitle.textContent = "الضاحية";
  else appTitle.textContent = (regions.find((g) => g.id === id) || {}).name || "الأقسام";
}).observe(page, { attributes: true, attributeFilter: ["class"] });
