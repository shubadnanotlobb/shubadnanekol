/* Background music: quiet, looping.
   Browsers (iPhone and Android) do not allow sound before the visitor touches
   the screen, so the music starts on the FIRST tap anywhere on the page.
   Put the mp3 next to index.html and set its name below. */
(function () {
  "use strict";

  var FILE = "christ4.mp3";     /* the music file name on GitHub */
  var VOLUME = 0.15;          /* 0 to 1. Always quiet, however loud the phone is. */
  var VOLUME_WHEEL = 0.04;    /* even quieter while the wheel window is open */
  var MUTE_KEY = "sbn_music_muted";
  var enabled = true;          /* switched from the admin page (settings/music) */

  var ctx = null;
  var gain = null;
  var src = null;
  var buffer = null;
  var started = false;
  var muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch (e) {}

  function wheelOpen() {
    return !!document.querySelector(".wl-modal:not([hidden])");
  }

  function targetVolume() {
    if (muted) return 0;
    return wheelOpen() ? VOLUME_WHEEL : VOLUME;
  }

  function applyVolume() {
    if (!gain || !ctx) return;
    try { gain.gain.setTargetAtTime(targetVolume(), ctx.currentTime, 0.25); } catch (e) {}
  }

  var bufferPromise = null;

  function makeCtx() {
    if (ctx) return true;
    try {
      try { if (navigator.audioSession) navigator.audioSession.type = "ambient"; } catch (e) {}
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
      return true;
    } catch (e) { return false; }
  }

  function load() {
    if (bufferPromise) return bufferPromise;
    bufferPromise = fetch(FILE)
      .then(function (r) {
        if (!r.ok) throw new Error("http " + r.status);
        return r.arrayBuffer();
      })
      .then(function (ab) {
        return new Promise(function (res, rej) {
          var p = ctx.decodeAudioData(ab, res, rej);
          if (p && p.catch) p.catch(rej);
        });
      });
    return bufferPromise;
  }

  function play() {
    if (!ctx || !buffer || src) return;
    src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(gain);
    src.start(0);
    try {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(targetVolume(), ctx.currentTime + 2.5);
    } catch (e) {}
  }

  /* Called from a real tap. iPhone only wakes the audio engine from inside one. */
  function unlock() {
    if (!enabled) return;
    if (!makeCtx()) return;
    try { if (ctx.state !== "running") ctx.resume(); } catch (e) {}
    try {
      var s = ctx.createBufferSource();
      s.buffer = ctx.createBuffer(1, 1, 22050);
      s.connect(ctx.destination);
      s.start(0);
    } catch (e) {}
    if (!started) {
      started = true;
      load().then(function (b) {
        buffer = b;
        play();
      }).catch(function () { /* file missing: stay silent */ });
    } else if (buffer) {
      play();
    }
    /* keep listening until the engine is really running */
    setTimeout(function () {
      if (ctx && ctx.state === "running") removeListeners();
    }, 250);
  }

  /* taps only (iPhone ignores pointerup for this) */
  var events = ["touchend", "click", "keydown"];
  function onTap() { unlock(); }
  function removeListeners() {
    events.forEach(function (n) { document.removeEventListener(n, onTap, true); });
  }
  events.forEach(function (n) { document.addEventListener(n, onTap, true); });

  /* pause when the page is hidden */
  document.addEventListener("visibilitychange", function () {
    if (!ctx) return;
    if (document.hidden) { try { ctx.suspend(); } catch (e) {} }
    else if (started) { try { ctx.resume(); } catch (e) {} }
  });

  /* lower while the wheel window is open */
  setInterval(applyVolume, 600);

  /* Admin switch (settings/music). Off = the button hides and the music stops.
     On = the button comes back and the music resumes (if the visitor already tapped). */
  function setEnabled(on) {
    enabled = on;
    var b = document.getElementById("mzBtn");
    if (b) b.style.display = on ? "" : "none";
    if (!on) {
      if (src) { try { src.stop(); } catch (e) {} src = null; }
    } else if (started && buffer) {
      play();
    }
  }
  var FB_CONFIG = {
    apiKey: "AIzaSyDIoVcSZQwj9M9X6kXSVGCiHkELDZvsB2Y",
    authDomain: "shubadnanotlob-7b128.firebaseapp.com",
    projectId: "shubadnanotlob-7b128",
    storageBucket: "shubadnanotlob-7b128.firebasestorage.app",
    messagingSenderId: "137645087727",
    appId: "1:137645087727:web:00c0099090e773ab3cf41a"
  };
  function watchSwitch() {
    Promise.all([
      import("https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js")
    ]).then(function (m) {
      var appMod = m[0], fs = m[1];
      /* In the app this copy of Firebase has no app yet, so create one. On the website one already exists. */
      var fbApp = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FB_CONFIG);
      var db = fs.getFirestore(fbApp);
      fs.onSnapshot(fs.doc(db, "settings", "music"), function (snap) {
        setEnabled(!snap.exists() || snap.data().on !== false);
      }, function (err) { console.warn("music switch", err); });
    }).catch(function (err) { console.warn("music switch", err); });
  }
  window.addEventListener("load", watchSwitch);

  /* small on/off button */
  function addButton() {
    if (document.getElementById("mzBtn")) return;
    var st = document.createElement("style");
    st.textContent =
      ".mz-btn{position:fixed;left:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:300;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.18);background:rgba(20,26,25,.85);color:#fff;display:grid;place-items:center;cursor:pointer;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);padding:0}" +
      ".mz-btn svg{width:22px;height:22px}" +
      ".mz-btn .mz-off{display:none}" +
      ".mz-btn.is-off .mz-on{display:none}" +
      ".mz-btn.is-off .mz-off{display:block}";
    document.head.appendChild(st);

    var b = document.createElement("button");
    b.type = "button";
    b.id = "mzBtn";
    b.className = "mz-btn" + (muted ? " is-off" : "");
    b.setAttribute("aria-label", "تشغيل أو إيقاف الموسيقى");
    b.innerHTML =
      '<svg class="mz-on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>' +
      '<svg class="mz-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/><path d="M3 3l18 18"/></svg>';
    b.addEventListener("click", function (e) {
      e.stopPropagation();
      muted = !muted;
      try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (err) {}
      b.className = "mz-btn" + (muted ? " is-off" : "");
      unlock();
      applyVolume();
    });
    document.body.appendChild(b);
  }

  if (document.body) addButton();
  else document.addEventListener("DOMContentLoaded", addButton);
})();
