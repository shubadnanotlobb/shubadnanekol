/* Install popup: shows on every visit until the app is installed.
   - iPhone / iPad : small window with one button "تثبيت على آيفون" that opens the picture guide.
   - Everyone else : a small window with "Android" and "iPhone" buttons.
   Never shown again once the app is installed, or when the customer taps "نزّلته من قبل". */
(function () {
  "use strict";

  var DONE_KEY = "sbn_install_done";
  var DELAY_MS = 2500;      /* wait after the page opens */

  function isIOS() {
    var ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod/i.test(ua)) return true;
    return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  }

  function isDone() {
    try { return localStorage.getItem(DONE_KEY) === "1"; } catch (e) { return false; }
  }

  function setDone() {
    try { localStorage.setItem(DONE_KEY, "1"); } catch (e) {}
  }

  function installed() {
    try {
      if (window.isStandaloneMode && window.isStandaloneMode()) { setDone(); return true; }
      if (window.isPwaInstalled && window.isPwaInstalled()) return true;
    } catch (e) {}
    return isDone();
  }

  window.addEventListener("appinstalled", function () {
    setDone();
    if (back) back.hidden = true;
  });

  function addStyle() {
    if (document.getElementById("ipStyle")) return;
    var s = document.createElement("style");
    s.id = "ipStyle";
    s.textContent =
      ".ip-back{position:fixed;inset:0;z-index:600;display:grid;place-items:center;padding:16px;background:rgba(5,8,7,.72)}" +
      ".ip-back[hidden]{display:none}" +
      ".ip-card{position:relative;width:min(100%,360px);box-sizing:border-box;padding:26px 20px 20px;border-radius:22px;text-align:center;color:#fff;font-family:inherit;background:linear-gradient(180deg,#171d1c,#0f1413);border:1px solid rgba(246,214,142,.4);box-shadow:0 20px 60px rgba(0,0,0,.6)}" +
      ".ip-x{position:absolute;top:10px;left:10px;width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.12);background:#222a29;color:#fff;font-size:20px;line-height:1;cursor:pointer}" +
      ".ip-title{margin:0 0 6px;font-size:20px;font-weight:700;color:#f6d68e}" +
      ".ip-sub{margin:0 0 18px;font-size:14px;color:rgba(255,255,255,.7);line-height:1.6}" +
      ".ip-btn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:50px;margin-top:10px;border-radius:14px;font:inherit;font-size:16px;font-weight:700;cursor:pointer;border:1px solid rgba(246,214,142,.4);background:#1a2120;color:#fff}" +
      ".ip-btn svg{width:22px;height:22px;flex:none}" +
      ".ip-btn.ip-android{border:0;background:linear-gradient(180deg,#3fb984,#2a9467)}" +
      ".ip-done{display:block;margin:14px auto 0;padding:6px 10px;border:0;background:none;color:rgba(255,255,255,.55);font:inherit;font-size:13px;text-decoration:underline;cursor:pointer}" +
      ".ip-hint{margin:12px 0 0;font-size:13px;color:#f6d68e;line-height:1.6}" +
      ".ip-hint[hidden]{display:none}";
    document.head.appendChild(s);
  }

  var back = null;

  function close() {
    if (back) back.hidden = true;
  }

  function openIosGuideSafe() {
    close();
    if (typeof window.openIosGuide === "function") window.openIosGuide();
  }

  function androidInstall() {
    var p = window.deferredPrompt;
    var hint = document.getElementById("ipHint");
    if (p && typeof p.prompt === "function") {
      try {
        p.prompt();
        if (p.userChoice && p.userChoice.then) {
          p.userChoice.then(function (r) {
            window.deferredPrompt = null;
            if (r && r.outcome === "accepted") { setDone(); close(); }
          });
        }
      } catch (e) {}
      return;
    }
    if (hint) {
      hint.hidden = false;
      hint.textContent = "افتح قائمة المتصفح (⋮) واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». إذا ما ظهر الخيار، افتح الموقع من Chrome.";
    }
  }

  function build() {
    addStyle();
    back = document.createElement("div");
    back.className = "ip-back";
    back.id = "ipBack";
    back.hidden = true;
    back.innerHTML =
      '<div class="ip-card" role="dialog" aria-modal="true" aria-labelledby="ipTitle">' +
        '<button type="button" class="ip-x" data-ip="close" aria-label="إغلاق">×</button>' +
        '<h2 class="ip-title" id="ipTitle">ثبّت التطبيق على جوالك</h2>' +
        '<p class="ip-sub">افتح «شو بدنا ناكل» بضغطة من شاشتك الرئيسية، بدون متصفح.</p>' +
        '<button type="button" class="ip-btn ip-android" data-ip="android">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 11l5 5 5-5M5 21h14"/></svg>' +
          'تنزيل على أندرويد</button>' +
        '<button type="button" class="ip-btn" data-ip="ios">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 11l5 5 5-5M5 21h14"/></svg>' +
          'تنزيل على آيفون</button>' +
        '<p class="ip-hint" id="ipHint" hidden></p>' +
        '<button type="button" class="ip-done" data-ip="done">نزّلته من قبل، لا تظهر هالنافذة</button>' +
      "</div>";
    document.body.appendChild(back);

    back.addEventListener("click", function (e) {
      if (e.target === back) return close();
      var b = e.target.closest("[data-ip]");
      if (!b) return;
      var act = b.getAttribute("data-ip");
      if (act === "close") close();
      else if (act === "android") androidInstall();
      else if (act === "ios") openIosGuideSafe();
      else if (act === "done") { setDone(); close(); }
    });
  }

  function show() {
    if (installed()) return;
    /* do not stack on top of another open window */
    var busy = document.querySelector(".wl-modal:not([hidden])");
    if (busy) return;

    if (!back) build();
    if (isIOS()) {
      var a = back.querySelector('[data-ip="android"]');
      if (a) a.style.display = "none";
      var i = back.querySelector('[data-ip="ios"]');
      if (i) {
        i.lastChild.nodeValue = "تثبيت على آيفون";
        i.className = "ip-btn ip-android";
      }
    }
    back.hidden = false;
  }

  function start() { setTimeout(show, DELAY_MS); }

  if (document.readyState === "complete") start();
  else window.addEventListener("load", start);
})();
