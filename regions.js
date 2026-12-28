import { getApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, doc, addDoc, updateDoc, deleteDoc, onSnapshot }
  from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL, getBytes, getMetadata }
  from "https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js";

// تصغير حجم الملف (الميجا) بدون ما تتغير أبعاد الصورة: بنخفّض جودة الضغط تدريجياً لحد ما تصير خفيفة
async function shrinkImage(file, targetBytes = 1000 * 1000) {
  if (!file || !file.type.startsWith("image/") || file.type === "image/gif" || file.type === "image/svg+xml") return file;
  let bitmap = null;
  try {
    bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d").drawImage(bitmap, 0, 0);
    let blob = null;
    for (let q = 0.9; q >= 0.5; q -= 0.08) {
      const attempt = await new Promise(res => canvas.toBlob(res, "image/webp", q));
      if (!attempt || attempt.type !== "image/webp") return file;
      blob = attempt;
      if (blob.size <= targetBytes) break;
    }
    if (!blob || blob.size >= file.size) return file;
    const name = (file.name || "image").replace(/\.[^.]+$/, "") + ".webp";
    return new File([blob], name, { type: "image/webp" });
  } catch (e) {
    return file;
  } finally {
    if (bitmap && bitmap.close) bitmap.close();
  }
}

const db = getFirestore(getApp());
const storage = getStorage(getApp());
let regions = [];
let editId = "";

// المناطق الثابتة: كروت مكتوبة بالـ index.html (class region-static)
// الصورة والإحداثية والـ id بتجي من الداتابيز حسب الاسم
const staticEls = Array.from(document.querySelectorAll(".region-static"));
const staticNames = new Set(staticEls.map(el => (el.dataset.name || "").trim()));
let regionsView = [];
function buildView() {
  regionsView = regions.filter(r => r.name.trim() !== "الضاحية").sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  return regionsView;
}
function syncStatic() {
  staticEls.forEach(el => {
    const name = (el.dataset.name || "").trim();
    const db = regions.find(r => r.name.trim() === name);
    el.dataset.region = db ? db.id : "";
    el.dataset.lat = db && typeof db.lat === "number" ? String(db.lat) : "";
    el.dataset.lng = db && typeof db.lng === "number" ? String(db.lng) : "";
    const img = el.querySelector(".rc2-img");
    if (img) {
      if (db && db.imgUrl) img.src = db.imgUrl;
      else img.removeAttribute("src");
    }
    const en = el.querySelector(".rc2-en");
    if (en && db && db.en) en.textContent = db.en;
  });
}

// خانة إضافة المناطق بالأدمن
const panel = document.createElement("section");
panel.className = "panel";
panel.innerHTML = `
  <h3 class="panel-title">المناطق</h3>
  <input class="field-control" id="regName" placeholder="اسم المنطقة ">
  <input class="field-control field-control--follow" id="regEn" placeholder="ENGLISH" dir="ltr">
  <input class="field-control" id="regCoords" placeholder="الإحداثيات: خط العرض, خط الطول" dir="ltr">
  <input class="field-control" id="regOrder" type="number" placeholder="الترتيب (1 = أول واحدة)" dir="ltr">
  <div class="upload-help-text">صورة الخلفية</div>
  <input type="file" id="regFile" accept="image/*">
  <button class="btn btn-primary btn-block" type="button" id="regSave" style="margin:12px 0">حفظ المنطقة</button>
  <div id="regList" class="admin-list"></div>`;
document.querySelector("#pageAdmin .admin-col").appendChild(panel);

// اختيار المنطقة بفورم المطعم
const field = document.createElement("div");
field.className = "field";
field.innerHTML = '<label class="field-label">المنطقة</label><select class="field-control" id="adminRegion"></select>';
document.getElementById("adminCategory").closest(".field").before(field);

// كروت المناطق تحت الضاحية، وخدمة العملاء بعدهن
const cards = document.createElement("div");
const hero = document.querySelector("#pageHome .home-top .region-card");
const column = document.createElement("div");
column.style.minWidth = "0";
hero.before(column);
column.append(hero, cards);
// المناطق الثابتة اللي بالـ HTML تنحط بعد الضاحية
staticEls.forEach(el => column.insertBefore(el, cards));

const $ = id => document.getElementById(id);

function render() {
  syncStatic();
  cards.innerHTML = "";
  $("regList").innerHTML = "";
  const select = $("adminRegion");
  const chosen = select.value;
  select.innerHTML = "";
  select.add(new Option("الضاحية", ""));

  buildView().forEach(r => {
    if (r.id) select.add(new Option(r.name, r.id));

    const card = document.createElement("a");
    card.href = "javascript:void(0)";
    card.className = "region-card rc2";
    card.dataset.region = r.id;
    card.style.marginTop = "16px";
    card.innerHTML = `<img class="rc2-img" alt=""><span class="rc2-scrim"></span>
      <span class="rc2-body"><span class="rc2-text"><span class="rc2-label">منطقة</span>
      <span class="rc2-name"></span><span class="rc2-en"></span></span>
      <span class="rc2-cta">تصفح المطاعم الآن<svg class="rc2-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></span></span>`;
    card.querySelector("img").src = r.imgUrl || "";
    card.querySelector(".rc2-name").textContent = r.name;
    card.querySelector(".rc2-en").textContent = r.en || "";
    // قريباً: الكارت بغشاء أسود خفيف، وما بينفتح
    if (r.soon) {
      card.classList.add("is-soon");
      card.style.cssText += ";position:relative;opacity:1;pointer-events:none";
      if (!document.getElementById("sbnSoonStyle")) {
        const st = document.createElement("style");
        st.id = "sbnSoonStyle";
        st.textContent =
          "@keyframes sbnSoonRing{0%{box-shadow:0 0 0 0 rgba(246,214,142,.6)}70%{box-shadow:0 0 0 16px rgba(246,214,142,0)}100%{box-shadow:0 0 0 0 rgba(246,214,142,0)}}" +
          ".sbn-soon-wrap{position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center}" +
          ".sbn-soon-txt{display:flex;align-items:center;justify-content:center;height:34px;padding:0 16px;border-radius:999px;background:rgba(58,42,12,.88);border:1.5px solid #e2b95f;color:#f6d68e;font-weight:800;font-size:13px;letter-spacing:.3px;white-space:nowrap;box-shadow:0 0 12px rgba(226,185,95,.35);animation:sbnSoonRing 1.8s ease-out infinite}" +
        document.head.appendChild(st);
      }
      const soonImg = card.querySelector("img");
      const soonScrim = card.querySelector(".rc2-scrim");
      if (soonScrim) soonScrim.style.display = "none";
      card.insertAdjacentHTML("beforeend",
        '<span aria-hidden="true" style="position:absolute;inset:0;z-index:2;background:rgba(0,0,0,.45);border-radius:inherit"></span>' +
        '<span class="sbn-soon-wrap"><span class="sbn-soon-txt">Coming Soon • قريباً</span></span>');
      card.setAttribute("aria-disabled", "true");
    }
    card.onclick = () => { if (!r.soon) window.openCategories(); };
    if (r.name.trim() !== "الضاحية" && !staticNames.has(r.name.trim())) cards.appendChild(card);
    if (!r.id) return;

    const row = document.createElement("div");
    row.className = "admin-row";
    row.innerHTML = `<div class="admin-row-main"></div>
      <button type="button" class="btn btn-sm btn-ghost">تعديل</button>
      <button type="button" class="btn btn-sm btn-ghost" data-soon>${r.soon ? "افتحها" : "Coming soon"}</button>
      <button type="button" class="btn btn-sm btn-danger">حذف</button>`;
    row.firstChild.textContent = r.name;
    const [edit, soonBtn, del] = row.querySelectorAll("button");
    soonBtn.onclick = async () => {
      try {
        await updateDoc(doc(db, "regions", r.id), { soon: !r.soon });
        window.showToast(r.soon ? "انفتحت للزبائن" : "صارت Coming soon", "success");
      } catch (e) {
        window.showToast("ما انحفظ: " + e.message, "error");
      }
    };
    edit.onclick = () => {
      editId = r.id;
      $("regName").value = r.name;
      $("regEn").value = r.en || "";
      $("regCoords").value = (typeof r.lat === "number" && typeof r.lng === "number") ? (r.lat + ", " + r.lng) : "";
      $("regOrder").value = typeof r.order === "number" ? r.order : "";
    };
    del.onclick = async () => {
      const used = (window.getLoadedRestaurants() || []).some(x => x.region === r.id);
      if (used) return window.showToast("في مطاعم بهالمنطقة، انقلها أولاً", "error");
      if (await window.showConfirm("حذف منطقة " + r.name + "؟")) {
        await deleteDoc(doc(db, "regions", r.id));
      }
    };
    $("regList").appendChild(row);
  });
  select.value = chosen;
}

$("regSave").onclick = async () => {
  const name = $("regName").value.trim();
  const file = $("regFile").files[0];
  if (!name) return window.showToast("اكتب اسم المنطقة", "error");
  try {
    const data = { name, en: $("regEn").value.trim().toUpperCase() };
    const orderText = $("regOrder").value.trim();
    data.order = orderText === "" ? 999 : Number(orderText);
    const coordText = $("regCoords").value.trim();
    if (coordText) {
      const parts = coordText.split(/[,\s]+/).filter(Boolean).map(Number);
      if (parts.length !== 2 || parts.some(n => !Number.isFinite(n))) return window.showToast("الإحداثيات لازم تكون: خط العرض, خط الطول", "error");
      data.lat = parts[0];
      data.lng = parts[1];
    } else if (editId) {
      data.lat = null;
      data.lng = null;
    }
    if (file) {
      const fileRef = ref(storage, "restaurant-images/region_imgs/cover/" + Date.now());
      const small = await shrinkImage(file);
      await uploadBytes(fileRef, small, { contentType: small.type });
      data.imgUrl = await getDownloadURL(fileRef);
    }
    if (editId) await updateDoc(doc(db, "regions", editId), data);
    else await addDoc(collection(db, "regions"), data);
    editId = "";
    $("regName").value = $("regEn").value = $("regCoords").value = $("regOrder").value = $("regFile").value = "";
    window.showToast("تم حفظ المنطقة", "success");
  } catch (e) {
    console.error(e);
    window.showToast("ما انحفظت: " + e.message, "error");
  }
};

/* ===== تصغير الصور القديمة (مرة وحدة من زر الأدمن) ===== */
const shrinkBtn = document.createElement("button");
shrinkBtn.type = "button";
shrinkBtn.className = "btn btn-block";
shrinkBtn.style.margin = "8px 0";
shrinkBtn.textContent = "صغّر الصور القديمة";
document.getElementById("regList").before(shrinkBtn);

// مسار الملف داخل Storage من الرابط
function storagePathFromUrl(url) {
  const m = url.match(/\/o\/([^?]+)/);
  if (!m) throw new Error("رابط صورة مش معروف");
  return decodeURIComponent(m[1]);
}

// يصغّر صورة قديمة ويرفعها كنسخة خفيفة، ويرجّع null إذا ما في داعي
async function shrinkOldUrl(url, folder) {
  const oldRef = ref(storage, storagePathFromUrl(url));
  const meta = await getMetadata(oldRef);
  if ((meta.size || 0) < 1000 * 1000) return null;
  const bytes = await getBytes(oldRef);
  const src = new File([bytes], "old.jpg", { type: meta.contentType || "image/jpeg" });
  const small = await shrinkImage(src);
  if (small === src) return null;
  const path = folder + "/" + Date.now() + "_" + Math.random().toString(36).slice(2, 7) + ".webp";
  const sref = ref(storage, path);
  await uploadBytes(sref, small, { contentType: "image/webp" });
  return { url: await getDownloadURL(sref), path };
}

let shrinkingOld = false;
shrinkBtn.onclick = async () => {
  if (shrinkingOld) return;
  if (!(await window.showConfirm("تصغير كل الصور القديمة الثقيلة؟ بياخد شوي وقت، ولا تسكّر الصفحة لحد ما تخلص."))) return;
  shrinkingOld = true;
  shrinkBtn.disabled = true;
  let done = 0;
  let failed = 0;
  let firstErr = null;
  try {
    for (const r of regions) {
      if (!r.imgUrl) continue;
      try {
        const out = await shrinkOldUrl(r.imgUrl, "restaurant-images/region_imgs/cover");
        if (out) {
          await updateDoc(doc(db, "regions", r.id), { imgUrl: out.url });
          done++;
        }
      } catch (e) {
        failed++;
        if (!firstErr) firstErr = e;
        console.warn(e);
      }
    }
    const list = (window.getLoadedRestaurants && window.getLoadedRestaurants()) || [];
    for (const rest of list) {
      const patch = {};
      try {
        if (rest.cover) {
          const o = await shrinkOldUrl(rest.cover, "restaurant-images/" + rest.id + "/cover");
          if (o) { patch.cover = o.url; patch.coverStoragePath = o.path; done++; }
        }
        if (rest.logo) {
          const o = await shrinkOldUrl(rest.logo, "restaurant-images/" + rest.id + "/logo");
          if (o) { patch.logo = o.url; patch.logoStoragePath = o.path; done++; }
        }
        if (Array.isArray(rest.gallery) && rest.gallery.length) {
          const newUrls = [...rest.gallery];
          const newPaths = Array.isArray(rest.galleryStoragePaths) ? [...rest.galleryStoragePaths] : [];
          let changed = false;
          for (let i = 0; i < rest.gallery.length; i++) {
            const o = await shrinkOldUrl(rest.gallery[i], "restaurant-images/" + rest.id + "/gallery");
            if (o) {
              newUrls[i] = o.url;
              newPaths[i] = o.path;
              changed = true;
              done++;
            }
          }
          if (changed) {
            patch.gallery = newUrls;
            patch.galleryStoragePaths = newPaths;
          }
        }
        if (Object.keys(patch).length) {
          await updateDoc(doc(db, "restaurants", rest.id), patch);
        }
      } catch (e) {
        failed++;
        if (!firstErr) firstErr = e;
        console.warn(e);
      }
    }
    window.showToast("خلصنا: صغّرنا " + done + " صورة" + (failed ? "، وفشل " + failed + (firstErr ? " (" + (firstErr.message || firstErr) + ")" : "") : ""), failed ? "error" : "success");
  } finally {
    shrinkingOld = false;
    shrinkBtn.disabled = false;
  }
};

// أي منطقة انكبست
document.addEventListener("click", e => {
  const card = e.target.closest(".region-card");
  if (card) localStorage.setItem("currentRegion", card.dataset.region || "");
}, true);

// عند "تعديل" مطعم، بيختار منطقتو
document.addEventListener("click", e => {
  const btn = e.target.closest('[data-admin-action="edit-restaurant"]');
  if (!btn) return;
  const r = (window.getLoadedRestaurants() || []).find(x => x.id === btn.dataset.id);
  $("adminRegion").value = (r && r.region) || "";
});

/* ===== الأقرب للزبون: Recommended ===== */
const BASE_CENTERS = [{ name: "الضاحية", lat: Number(hero.dataset.lat), lng: Number(hero.dataset.lng) }];
let sbnPos = null;
let sbnNearest = "";
(function sbnRecStyle() {
  const st = document.createElement("style");
  st.textContent = ".sbn-rec{position:absolute;top:14px;left:14px;z-index:4;background:#e2b95f;color:#1a1305;font-size:12px;font-weight:800;letter-spacing:.3px;padding:4px 10px;border-radius:999px;pointer-events:none}";
  document.head.appendChild(st);
})();
function findNearest() {
  if (!sbnPos) return "";
  const staticCenters = Array.from(document.querySelectorAll(".region-static")).map(el => ({
    name: (el.querySelector(".rc2-name")?.textContent || "").trim(),
    lat: Number(el.dataset.lat), lng: Number(el.dataset.lng)
  })).filter(c => Number.isFinite(c.lat) && Number.isFinite(c.lng));
  const list = [...BASE_CENTERS, ...staticCenters, ...regionsView
    .filter(r => r.name.trim() !== "الضاحية" && !r.soon && typeof r.lat === "number" && typeof r.lng === "number")
    .map(r => ({ name: r.name, lat: r.lat, lng: r.lng }))];
  let best = "", bestD = Infinity;
  list.forEach(c => {
    const d = (sbnPos.la - c.lat) ** 2 + ((sbnPos.lo - c.lng) * Math.cos(sbnPos.la * Math.PI / 180)) ** 2;
    if (d < bestD) { bestD = d; best = c.name; }
  });
  return best;
}
function applyRec() {
  sbnNearest = findNearest();
  document.querySelectorAll(".sbn-rec").forEach(b => b.remove());
  // ارجع رجّع الكروت المنقولة فوق (إذا كانت موجودة من قبل)
  column.querySelectorAll(":scope > .region-card.rc2[data-region]:not(.region-static)").forEach(c => c.remove());
  staticEls.forEach(el => column.insertBefore(el, cards));
  if (!sbnNearest) return;
  document.querySelectorAll(".region-card.rc2").forEach(card => {
    if (card === hero) return;
    if (card.classList.contains("is-soon")) return;
    const name = (card.querySelector(".rc2-name")?.textContent || "").trim();
    if (name !== sbnNearest) return;
    const b = document.createElement("span");
    b.className = "sbn-rec";
    b.textContent = "Recommended";
    card.appendChild(b);
    column.insertBefore(card, hero);
  });
  if (hero && sbnNearest === ((hero.querySelector(".rc2-name")?.textContent || "").trim())) {
    if (!hero.querySelector(".sbn-rec")) {
      const hb = document.createElement("span");
      hb.className = "sbn-rec";
      hb.textContent = "Recommended";
      hero.appendChild(hb);
    }
  }
}
/* ===== طلب الموقع برسالة من الموقع ===== */
const SBN_LOC_KEY = "sbnLocState";
let locCard = null;
function askLocation() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(pos => {
    sbnPos = { la: pos.coords.latitude, lo: pos.coords.longitude };
    try { localStorage.setItem(SBN_LOC_KEY, "yes"); } catch (e) {}
    hideLocCard();
    applyRec();
    if (window.showToast) window.showToast("تمام! المنطقة الأقرب إلك عليها Recommended", "success");
  }, err => {
    const msg = err && err.code === 1 ? "الموقع مقفول بالمتصفح أو بالتلفون. افتح إعدادات الموقع وفعّله لهالموقع."
      : err && err.code === 2 ? "ما قدرنا نحدد موقعك. فعّل خدمة الموقع (GPS) بالتلفون وجرّب مرة تانية."
      : "انتهت المهلة، جرّب مرة تانية.";
    if (window.showToast) window.showToast(msg, "error");
    if (err && err.code === 1) { try { localStorage.setItem(SBN_LOC_KEY, "no"); } catch (e) {} }
    hideLocCard();
  }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
}
function hideLocCard() {
  if (locCard) { locCard.remove(); locCard = null; }
}
function showLocCard() {
  if (locCard) return;
  locCard = document.createElement("div");
  locCard.className = "sbn-loc";
  locCard.innerHTML =
    '<div class="sbn-loc-title">السماح بتفعيل اللوكيشن</div>' +
    '<div class="sbn-loc-text">بخدمتك بشكل أفضل، يرجى السماح لمعرفة موقعك لخدمتك بشكل أفضل.</div>' +
    '<div class="sbn-loc-btns"><button type="button" class="sbn-loc-ok">سماح</button><button type="button" class="sbn-loc-no">رفض</button></div>';
  document.body.appendChild(locCard);
  locCard.querySelector(".sbn-loc-ok").onclick = askLocation;
  locCard.querySelector(".sbn-loc-no").onclick = () => {
    try { localStorage.setItem(SBN_LOC_KEY, "no"); } catch (e) {}
    hideLocCard();
  };
}
(function sbnLocStart() {
  const st = document.createElement("style");
  st.textContent =
    ".sbn-loc{position:fixed;left:0;right:0;bottom:0;z-index:700;height:50vh;min-height:300px;box-sizing:border-box;background:#0f1a17;border-top:1px solid rgba(226,185,95,.55);border-radius:22px 22px 0 0;padding:28px 22px 26px;color:#fff;box-shadow:0 -10px 30px rgba(0,0,0,.5);direction:rtl;text-align:right;display:flex;flex-direction:column;justify-content:space-between;animation:sbnLocUp .35s ease-out}" +
    "@keyframes sbnLocUp{from{transform:translateY(100%)}to{transform:translateY(0)}}" +
    ".sbn-loc-title{font-weight:800;font-size:22px;color:#f6d68e;line-height:1.3}" +
    ".sbn-loc-text{font-size:17px;line-height:1.8;opacity:.92}" +
    ".sbn-loc-btns{display:flex;flex-direction:column;gap:10px}" +
    ".sbn-loc-btns button{width:100%;height:52px;border-radius:14px;font:inherit;font-weight:700;font-size:17px;cursor:pointer}" +
    ".sbn-loc-ok{background:#3fb984;border:1px solid #3fb984;color:#06140e}" +
    ".sbn-loc-no{background:transparent;border:1px solid rgba(255,255,255,.25);color:#fff}";
  document.head.appendChild(st);
  let state = "", at = 0;
  try {
    state = localStorage.getItem(SBN_LOC_KEY) || "";
    at = Number(localStorage.getItem(SBN_LOC_KEY + "_at") || 0);
  } catch (e) {}
  if (state === "no") return;
  if (state === "yes") { askLocation(); return; }
  if (state === "later" && Date.now() - at < 3 * 24 * 3600 * 1000) return;
  setTimeout(showLocCard, 3000);
})();

// كل المناطق تنعرض مع بعض: بعد ما تجي الداتا والصور
let regionsRevealed = false;
function revealRegions() {
  if (regionsRevealed) return;
  regionsRevealed = true;
  const done = () => document.body.classList.remove("regions-loading");
  const pending = Array.from(document.querySelectorAll(".home-top .rc2-img"))
    .filter(i => i.getAttribute("src") && !i.complete);
  if (!pending.length) return done();
  let left = pending.length;
  const tick = () => { if (--left <= 0) done(); };
  pending.forEach(i => {
    i.addEventListener("load", tick, { once: true });
    i.addEventListener("error", tick, { once: true });
  });
  setTimeout(done, 5000);
}

onSnapshot(collection(db, "regions"), snap => {
  regions = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  render();
  applyRec();
  revealRegions();
}, () => revealRegions());
render();
applyRec();
// عدّاد الأشخاص لكل منطقة
import { setDoc, increment } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

document.addEventListener("click", (e) => {
  const card = e.target.closest(".region-card");
  if (!card || localStorage.getItem("shu_is_admin") === "1") return;

  const id = card.dataset.region || "dahye";
  if (sessionStorage.getItem("visit_region_" + id)) return;
  sessionStorage.setItem("visit_region_" + id, "1");

  const isNew = !localStorage.getItem("seen_region_" + id);
  localStorage.setItem("seen_region_" + id, "1");

  setDoc(doc(db, "stats_regions", id), {
    visits: increment(1),
    uniqueVisitors: increment(isNew ? 1 : 0)
  }, { merge: true }).catch((err) => console.warn("region stats:", err));
});
