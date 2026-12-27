// شريط إعلانات المطاعم
import { getApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, doc, setDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js";

const adsDoc = doc(getFirestore(getApp()), "settings", "ads");
const storage = getStorage(getApp());
const $ = (id) => document.getElementById(id);
const restaurants = () => window.getLoadedRestaurants() || [];
let ads = [];
let index = 0;

// الشريط أعلى الصفحة الرئيسية
const banner = document.createElement("div");
banner.style.cssText = "position:relative;width:100%;aspect-ratio:2.2/1;max-height:300px;border-radius:20px;overflow:hidden;margin-bottom:16px;cursor:pointer;background:#0a1020;display:none";
banner.innerHTML = '<img alt="" style="width:100%;height:100%;object-fit:cover;transition:opacity .4s">' +
  '<div style="position:absolute;bottom:0;left:0;right:0;padding:24px 14px 10px;background:linear-gradient(transparent,rgba(0,0,0,.8));color:#fff;font-weight:700;font-size:18px"></div>';
$("pageHome").prepend(banner);
const image = banner.querySelector("img");
const title = banner.lastElementChild;
image.onload = () => { image.style.opacity = 1; };

function show() {
  banner.style.display = ads.length ? "block" : "none";
  if (!ads.length) return;
  index = index % ads.length;
  const ad = ads[index];
  if (image.getAttribute("src") !== ad.img) {
    image.style.opacity = 0;
    image.src = ad.img;
  }
  title.textContent = ad.name;
}

setInterval(() => { if (ads.length > 1) { index++; show(); } }, 4000);

banner.onclick = (e) => {
  const r = ads[index] && restaurants().find((x) => x.id === ads[index].restId);
  if (r) window.openRestaurantProfile(r, e);
};

// خانة الإعلانات بالأدمن
const panel = document.createElement("section");
panel.className = "panel";
panel.innerHTML = `
  <h3 class="panel-title">الإعلانات</h3>
  <select class="field-control" id="adRest"></select>
  <div class="upload-help-text">صورة الإعلان (اختياري، وإلا منستعمل غلاف المطعم)</div>
  <input type="file" id="adFile" accept="image/*">
  <button class="btn btn-primary btn-block" type="button" id="adAdd" style="margin:12px 0">إضافة إعلان</button>
  <div id="adList" class="admin-list"></div>`;
document.querySelector("#pageAdmin .admin-col").appendChild(panel);

function fillSelect() {
  const chosen = $("adRest").value;
  $("adRest").innerHTML = "";
  $("adRest").add(new Option("اختر مطعم", ""));
  restaurants()
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .forEach((r) => $("adRest").add(new Option(r.name, r.id)));
  $("adRest").value = chosen;
}
fillSelect();
$("adRest").onpointerdown = $("adRest").onfocus = () => {
  if ($("adRest").options.length !== restaurants().length + 1) fillSelect();
};

function renderList() {
  $("adList").innerHTML = "";
  ads.forEach((ad, i) => {
    const row = document.createElement("div");
    row.className = "admin-row";
    row.innerHTML = '<div class="admin-row-main"></div><button type="button" class="btn btn-sm btn-danger">حذف</button>';
    row.firstChild.textContent = ad.name;
    row.querySelector("button").onclick = async () => {
      if (await window.showConfirm("حذف إعلان " + ad.name + "؟")) {
        await setDoc(adsDoc, { items: ads.filter((_, n) => n !== i) });
      }
    };
    $("adList").appendChild(row);
  });
}

$("adAdd").onclick = async () => {
  const r = restaurants().find((x) => x.id === $("adRest").value);
  if (!r) return window.showToast("اختر مطعم أولاً", "error");
  const file = $("adFile").files[0];
  $("adAdd").disabled = true;
  try {
    let img = r.cover || r.logo || "";
    if (file) {
      const fileRef = ref(storage, "restaurant-images/ads/cover/" + Date.now());
      await uploadBytes(fileRef, file, { contentType: file.type });
      img = await getDownloadURL(fileRef);
    }
    await setDoc(adsDoc, { items: [...ads, { restId: r.id, name: r.name, img }] });
    $("adFile").value = $("adRest").value = "";
    window.showToast("تمت إضافة الإعلان", "success");
  } catch (e) {
    window.showToast("ما انحفظ: " + e.message, "error");
  }
  $("adAdd").disabled = false;
};

onSnapshot(adsDoc, (snap) => {
  ads = (snap.exists() && snap.data().items) || [];
  renderList();
  show();
});
