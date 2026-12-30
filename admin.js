// ترتيب صفحة الأدمن: اختيار المنطقة، تبويبات، والمطاعم حسب القسم
import { getApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const page = $("pageAdmin");
const col = page.querySelector(".admin-col");
const grid = page.querySelector(".admin-grid");
const side = page.querySelector(".admin-col-side");
const oldList = $("adminManageListContainer");

let regions = [];
let region = localStorage.getItem("adminViewRegion") || "dahye";
let tab = "list";
let formOpen = false;
const openCats = new Set();

const regionName = () => (region === "dahye" ? "الضاحية" : (regions.find((g) => g.id === region) || {}).name || "");

function el(tag, css, text) {
  const node = document.createElement(tag);
  if (css) node.style.cssText = css;
  if (text) node.textContent = text;
  return node;
}

function button(text, className, onclick) {
  const b = el("button", "", text);
  b.type = "button";
  b.className = "btn " + className;
  b.onclick = onclick;
  return b;
}

// ---------- الخانات الموجودة ----------
const panelByTitle = (title) =>
  [...col.querySelectorAll("section.panel")].find((p) => p.querySelector(".panel-title")?.textContent.trim() === title);
const catPanel = $("categoryFormTitle").closest(".panel");
const formPanel = $("formTitle").closest(".panel");

// عمود واحد بدل عمودين
grid.style.gridTemplateColumns = "minmax(0,1fr)";
grid.style.maxWidth = "720px";
grid.style.margin = "0 auto";
side.style.display = "none";

// ---------- الرأس: المنطقة والتبويبات ----------
const head = el("div", "margin-bottom:16px");
const regionLabel = el("div", "margin:0 0 8px;font-size:13px;opacity:.65", "اختر المنطقة");
const regionBar = el("div", "display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px");
const tabBar = el("div", "display:flex;gap:4px;margin-top:16px;border-bottom:1px solid var(--line-strong)");
head.append(regionLabel, regionBar, tabBar);

const statsButton = col.querySelector('button[onclick*="openStatsPage"]');
if (statsButton) statsButton.after(head);
else col.prepend(head);

// زر الخروج بيضل ظاهر
const logout = formPanel.querySelector('button[onclick*="logoutAdmin"]');
if (logout) {
  logout.className = "btn btn-danger btn-sm";
  logout.style.cssText = "display:block;margin:0 0 12px auto";
  col.prepend(logout);
}

// ---------- لائحة المطاعم ----------
const listPanel = el("section");
listPanel.className = "panel";
const addButton = button("", "btn-primary btn-block", () => {
  window.resetAdminForm();
  setRegionField();
  formOpen = true;
  apply();
  formPanel.scrollIntoView({ behavior: "smooth" });
});
const find = el("input", "margin:12px 0");
find.className = "field-control";
find.placeholder = "ابحث عن مطعم...";
const groupsBox = el("div");
listPanel.append(addButton, find, groupsBox);
head.after(listPanel);

const backButton = button("→ رجوع للائحة المطاعم", "btn-ghost btn-block", () => {
  window.resetAdminForm();
  formOpen = false;
  apply();
});
backButton.style.marginBottom = "12px";
formPanel.before(backButton);

function setRegionField() {
  const field = $("adminRegion");
  if (field) field.value = region === "dahye" ? "" : region;
}

// منكبس على الأزرار الأصلية المخبّاية
function oldAction(action, id) {
  const b = [...oldList.querySelectorAll('[data-admin-action="' + action + '"]')].find((x) => x.dataset.id === id);
  if (b) b.click();
}

function renderList() {
  addButton.textContent = "+ إضافة مطعم (" + regionName() + ")";
  groupsBox.innerHTML = "";
  const all = window.getLoadedRestaurants ? window.getLoadedRestaurants() : null;
  if (!all) {
    groupsBox.append(el("div", "padding:16px 0;opacity:.6", "عم تحمّل المطاعم..."));
    return;
  }
  const cats = (window.getLoadedCategories && window.getLoadedCategories()) || [];
  const word = find.value.trim().toLowerCase();
  const mine = all.filter((r) => (r.region || "dahye") === region && String(r.name || "").toLowerCase().includes(word));
  const groups = cats.map((c) => ({ id: c.id, name: c.nameAr || c.nameEn || c.id, items: mine.filter((r) => r.category === c.id) }));
  const known = new Set(cats.map((c) => c.id));
  groups.push({ id: "-", name: "بلا قسم", items: mine.filter((r) => !known.has(r.category)) });

  groups.filter((g) => g.items.length).forEach((g) => {
    const open = !!word || openCats.has(g.id);
    const card = el("div", "border:1px solid var(--line-strong);border-radius:12px;margin-bottom:8px;overflow:hidden");
    const top = el("button", "display:flex;justify-content:space-between;align-items:center;width:100%;padding:15px 14px;border:0;background:var(--surface-2);color:var(--text);font:inherit;font-weight:700;cursor:pointer");
    top.type = "button";
    top.setAttribute("aria-expanded", String(open));
    top.append(el("span", "", g.name + " (" + g.items.length + ")"), el("span", "color:#22c0b3", open ? "▲" : "▼"));
    top.onclick = () => {
      if (openCats.has(g.id)) openCats.delete(g.id); else openCats.add(g.id);
      renderList();
    };
    card.append(top);
    if (open) {
      g.items
        .slice()
        .sort((a, b) => String(a.name).localeCompare(String(b.name)))
        .forEach((r) => {
          const line = el("div", "display:flex;align-items:center;gap:8px;padding:10px 14px;border-top:1px solid var(--line)");
          line.append(
            el("span", "flex:1;min-width:0;overflow-wrap:anywhere", r.name),
            button("تعديل", "btn-sm btn-ghost", () => {
              formOpen = true;
              apply();
              oldAction("edit-restaurant", r.id);
              formPanel.scrollIntoView({ behavior: "smooth" });
            }),
            button("حذف", "btn-sm btn-danger", () => oldAction("delete-restaurant", r.id))
          );
          card.append(line);
        });
    }
    groupsBox.append(card);
  });

  if (!groupsBox.children.length) groupsBox.append(el("div", "padding:16px 0;opacity:.6", "ما في مطاعم بهالمنطقة بعد."));
}
find.oninput = renderList;

// ---------- أقسام كل منطقة ----------
const catsDoc = doc(getFirestore(getApp()), "settings", "regionCats");
let hidden = {}; // { المنطقة: [الأقسام المشالة] }
let genRegion = ""; // المنطقة المفتوحة بخانة "عام"
let genMenu = false;
let only = {}; // { القسم: المنطقة } للأقسام المضافة لمنطقة وحدة
let pending = null; // قسم جديد عم ينحفظ

const catsPanel = el("section");
catsPanel.className = "panel";
catPanel.before(catsPanel);

const allCats = () => (window.getLoadedCategories && window.getLoadedCategories()) || [];
const allRegions = () => [{ id: "dahye", name: "الضاحية" }, ...regions];

const visibleIn = (c, regionId) => !(hidden[regionId] || []).includes(c.id) && (!only[c.id] || only[c.id] === regionId);

async function saveRegionCats(changes, done) {
  try {
    await setDoc(catsDoc, { hidden, only, ...changes });
    if (done) window.showToast(done, "success");
  } catch (e) {
    window.showToast("ما انحفظ: " + e.message, "error");
  }
}

// لائحة المنطقة المختارة تحت فورم القسم، بدل اللائحة العامة
const oldCats = $("adminManageCategoriesContainer");
[...catPanel.querySelectorAll(".divider, .panel-subtitle"), oldCats].forEach((n) => (n.style.display = "none"));
const scopeNote = el("div", "margin-bottom:12px;padding:10px 12px;border-radius:10px;background:rgba(25,169,157,.15);font-weight:700");
catPanel.prepend(scopeNote);
const regionCats = el("div", "margin-top:18px");
catPanel.append(regionCats);

function oldCatAction(action, id) {
  const b = [...oldCats.querySelectorAll('[data-admin-action="' + action + '"]')].find((x) => x.dataset.id === id);
  if (b) b.click();
}

// قسم جديد بينضاف للمنطقة المفتوحة بس
catPanel.querySelector('button[onclick*="saveCategoryToFirebase"]')?.addEventListener("click", () => {
  pending = $("editCatDocId").value ? null : { region: genRegion, known: new Set(allCats().map((c) => c.id)) };
}, true);

function claimNewCategory() {
  if (!pending) return;
  const fresh = allCats().filter((c) => !pending.known.has(c.id));
  if (!fresh.length) return;
  fresh.forEach((c) => (only = { ...only, [c.id]: pending.region }));
  pending = null;
  saveRegionCats({});
}

function renderCats() {
  claimNewCategory();
  const current = allRegions().find((g) => g.id === genRegion);
  catsPanel.innerHTML = "";

  const head = el("button", "display:flex;justify-content:space-between;align-items:center;width:100%;padding:15px 14px;border:1px solid #19a99d;border-radius:12px;background:var(--surface-2);color:var(--text);font-family:inherit;font-size:16px;font-weight:700;cursor:pointer");
  head.type = "button";
  head.setAttribute("aria-expanded", String(genMenu));
  head.append(el("span", "", current ? current.name : "أقسام كل منطقة: اختر المنطقة"), el("span", "color:#22c0b3", genMenu ? "▲" : "▼"));
  head.onclick = () => {
    genMenu = !genMenu;
    renderCats();
  };
  catsPanel.append(head);

  if (genMenu) {
    const list = el("div", "margin-top:6px;border:1px solid var(--line-strong);border-radius:12px;overflow:hidden;max-height:300px;overflow-y:auto");
    allRegions().forEach((g, i) => {
      const item = el("button", "display:block;width:100%;min-height:52px;padding:12px 14px;border:0;background:#000;color:#fff;font-family:inherit;font-size:15px;font-weight:600;text-align:right;cursor:pointer", g.name);
      item.type = "button";
      if (i) item.style.borderTop = "1px solid #262c2b";
      item.onclick = () => {
        genRegion = g.id;
        genMenu = false;
        pending = null;
        window.resetCategoryForm();
        renderCats();
        apply();
      };
      list.append(item);
    });
    catsPanel.append(list);
  }

  regionCats.innerHTML = "";
  if (!current) return;
  scopeNote.textContent = "أقسام " + current.name;
  regionCats.append(el("h4", "margin:0 0 8px", "أقسام " + current.name + " المنشورة"));

  allCats().forEach((c) => {
    // قسم خاص بمنطقة تانية ما بيبين هون
    if (only[c.id] && only[c.id] !== current.id) return;
    const name = c.nameAr || c.nameEn || c.id;
    const removed = !visibleIn(c, current.id);
    const line = el("div", "display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--line)");
    line.append(el("span", "flex:1;font-weight:700;opacity:" + (removed ? ".4" : "1"), name + (removed ? " - ممحي" : "")));
    const others = (hidden[current.id] || []).filter((x) => x !== c.id);
    if (removed) {
      line.append(button("رجّع", "btn-sm btn-ghost", () => saveRegionCats({ hidden: { ...hidden, [current.id]: others } }, "رجع القسم")));
    } else {
      line.append(
        button("تعديل", "btn-sm btn-ghost", () => {
          oldCatAction("edit-category", c.id);
          catPanel.scrollIntoView({ behavior: "smooth" });
        }),
        button("امحي", "btn-sm btn-danger", async () => {
          // قسم خاص بهالمنطقة: بينمحى كلياً
          if (only[c.id]) return oldCatAction("delete-category", c.id);
          if (await window.showConfirm("امحي قسم " + name + " من " + current.name + " بس؟")) {
            await saveRegionCats({ hidden: { ...hidden, [current.id]: [...others, c.id] } }, "انمحى من " + current.name);
          }
        })
      );
    }
    regionCats.append(line);
  });
}

// بالموقع: منخبّي الأقسام المشالة من منطقة الزبون
const catGrid = $("categoriesGridContainer");
function filterSiteCats() {
  if (!catGrid) return;
  const here = localStorage.getItem("currentRegion") || "dahye";
  const off = allCats().filter((c) => !visibleIn(c, here));
  catGrid.querySelectorAll(".category-card").forEach((card) => {
    const texts = [...card.querySelectorAll(".cat-body *")].map((n) => n.textContent.trim());
    const src = card.querySelector("img")?.getAttribute("src") || "";
    const hide = off.some((c) => (!src || src === c.imgUrl) && [c.nameAr, c.nameEn].some((n) => n && texts.includes(n.trim())));
    card.style.display = hide ? "none" : "";
  });
}
if (catGrid) {
  new MutationObserver(filterSiteCats).observe(catGrid, { childList: true });
  new MutationObserver(filterSiteCats).observe($("pageCategories"), { attributes: true, attributeFilter: ["class"] });
}

// ---------- شو بيبين ----------
const show = (node, on) => {
  if (node) node.style.display = on ? "" : "none";
};

// بخانة الإعلانات والضيع منخلّي بس زر المنطقة المختارة
function filterRegionButtons(panel) {
  if (!panel) return;
  panel.querySelectorAll("button").forEach((b) => show(b, b.textContent.startsWith(regionName() + " (")));
  panel.querySelectorAll(".upload-help-text").forEach((n) => show(n, false));
}

function apply() {
  const ads = panelByTitle("الإعلانات");
  const areas = panelByTitle("الضيع والأحياء");
  const regionsPanel = panelByTitle("المناطق");

  show(regionLabel, tab !== "general");
  show(regionBar, tab !== "general");
  show(listPanel, tab === "list" && !formOpen);
  show(formPanel, tab === "list" && formOpen);
  show(backButton, tab === "list" && formOpen);
  show(ads, tab === "ads");
  show(areas, tab === "areas");
  show(catsPanel, tab === "general");
  show(catPanel, tab === "general" && !!genRegion);
  show(regionsPanel, tab === "general");
  filterRegionButtons(ads);
  filterRegionButtons(areas);
}

function renderHead() {
  regionBar.innerHTML = "";
  [{ id: "dahye", name: "الضاحية" }, ...regions].forEach((g) => {
    const on = g.id === region;
    const b = button(g.name, "btn-ghost", () => {
      region = g.id;
      localStorage.setItem("adminViewRegion", region);
      formOpen = false;
      openCats.clear();
      find.value = "";
      window.resetAdminForm();
      setRegionField();
      refresh();
    });
    b.style.cssText = "min-height:50px;font-weight:700;" + (on ? "border:2px solid #19a99d;background:rgba(25,169,157,.2)" : "border:1px solid var(--line-strong)");
    b.setAttribute("aria-pressed", String(on));
    regionBar.append(b);
  });

  tabBar.innerHTML = "";
  [["list", "المطاعم"], ["ads", "الإعلانات"], ["areas", "الضيع"], ["general", "عام"]].forEach(([id, name]) => {
    const b = el("button", "flex:1;padding:12px 2px;font-size:14px;border:0;border-bottom:3px solid " + (id === tab ? "#19a99d" : "transparent") +
      ";background:none;color:var(--text);font-family:inherit;font-weight:700;cursor:pointer;opacity:" + (id === tab ? "1" : ".6"), name);
    b.type = "button";
    b.onclick = () => {
      tab = id;
      renderHead();
      apply();
    };
    tabBar.append(b);
  });
}

function refresh() {
  renderHead();
  renderList();
  renderCats();
  apply();
}

// أي تغيير باللوائح الأصلية منحدّث
const watch = new MutationObserver(() => {
  renderList();
  renderCats();
  apply();
});
watch.observe(oldList, { childList: true });
watch.observe($("adminManageCategoriesContainer"), { childList: true });
[panelByTitle("الإعلانات"), panelByTitle("الضيع والأحياء")].forEach((panel) => {
  if (panel) new MutationObserver(() => filterRegionButtons(panel)).observe(panel, { childList: true, subtree: true });
});
new MutationObserver(() => {
  if (page.classList.contains("active")) refresh();
}).observe(page, { attributes: true, attributeFilter: ["class"] });

onSnapshot(collection(getFirestore(getApp()), "regions"), (snap) => {
  regions = snap.docs.map((d) => ({ id: d.id, name: d.data().name }));
  if (region !== "dahye" && !regions.some((g) => g.id === region)) region = "dahye";
  refresh();
});

onSnapshot(catsDoc, (snap) => {
  hidden = (snap.exists() && snap.data().hidden) || {};
  only = (snap.exists() && snap.data().only) || {};
  renderCats();
  filterSiteCats();
});

refresh();

/* ---------- Switches: Christmas on the wheel + music (live, no app update) ---------- */
(function adminSwitches() {
  if (!col) return;
  const db = getFirestore(getApp());
  const on = { xmas: true, music: true };

  const panel = el("div", "margin:12px 0;padding:14px;border:1px solid rgba(255,255,255,.12);border-radius:14px;");
  panel.appendChild(el("div", "font-weight:700;margin-bottom:10px;", "التحكم بالعرض (بدون ابديت)"));

  const rows = {};
  function makeRow(key, label) {
    const row = el("div", "display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;");
    const txt = el("span", "", label);
    const status = el("span", "font-size:13px;opacity:.8;", "");
    const btn = button("", "btn-ghost", async () => {
      try {
        await setDoc(doc(db, "settings", key), { on: !on[key] }, { merge: true });
      } catch (e) {
        const msg = "ما قدرنا نحفظ: " + (e && e.message ? e.message : e);
        if (typeof window.showToast === "function") window.showToast(msg, "error");
        else alert(msg);
      }
    });
    row.append(txt, status, btn);
    panel.appendChild(row);
    rows[key] = { btn, status };
  }
  makeRow("xmas", "زينة عيد الميلاد (الدولاب)");
  makeRow("music", "الموسيقى وزر الصوت");

  function render(key) {
    const r = rows[key];
    r.status.textContent = on[key] ? "مفعّل" : "متوقف";
    r.btn.textContent = on[key] ? "إيقاف" : "تشغيل";
  }

  onSnapshot(doc(db, "settings", "xmas"), (snap) => {
    on.xmas = !snap.exists() || snap.data().on !== false;
    render("xmas");
  });
  onSnapshot(doc(db, "settings", "music"), (snap) => {
    on.music = !snap.exists() || snap.data().on !== false;
    render("music");
  });

  col.appendChild(panel);
})();
