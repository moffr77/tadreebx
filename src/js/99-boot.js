/* ============================================================
   التشغيل
   ============================================================ */
/* ---------- الصوت: ملفات خارجية جانب index.html ----------
   ./audio/<lessonId>/<n>.mp3 + ./audio/durations.json
   التحميل غير متزامن: التطبيق بيفتح فورًا، والسبورة بتشتغل بتقدير الكلام
   (كلمة × ٣٦٠ مللي) لحد ما المدد الحقيقية توصل. لو الملفات مش موجودة، كل حاجة تكمّل
   من غير صوت ومن غير أي رسالة خطأ. */
function loadDurations() {
  var applied = false;
  function apply(raw) {
    if (applied || !raw || typeof raw !== 'object') return;
    applied = true;
    /* توحيد الوحدة: أي رقم أقل من ١٠٠٠ معناه ثواني (الملف الجديد بالثواني،
       والقديم كان بالمللي) — تحويل وحدة، مش حساب مدة */
    var map = {};
    var n = 0;
    for (var k in raw) {
      if (!Object.prototype.hasOwnProperty.call(raw, k)) continue;
      var src = raw[k] || {};
      var out = {};
      for (var st in src) {
        if (!Object.prototype.hasOwnProperty.call(src, st)) continue;
        var v = Number(src[st]);
        if (!isFinite(v) || v <= 0) continue;
        out[st] = v < 1000 ? Math.round(v * 1000) : Math.round(v);
      }
      if (Object.keys(out).length) { map[k] = out; n++; }
    }
    if (!n) return;
    /* دمج فوق اللي جوه الملف نفسه: لو الملف الخارجي فيه دروس أقل،
       الدروس التانية بتفضل بمددها الصحيحة بدل ما تتمسح */
    var base = window.TX_DUR || {};
    for (var lid in map) { if (Object.prototype.hasOwnProperty.call(map, lid)) base[lid] = map[lid]; }
    window.TX_DUR = base;
    AUDIO_READY = true;
    AUDIO_CHECKED = true;
    try { localStorage.setItem('tx.audio', '1'); } catch (e) {}
    if (route.name === 'home' || route.name === 'subject' || route.name === 'account' ||
        route.name === 'library' || route.name === 'progress' || route.name === 'more') {
      render();
    } else if (route.name === 'lesson') {
      var el = document.getElementById('bbState');
      if (el && state.sound) el.textContent = 'بيتشرح بالصوت';
      /* لو المدد وصلت والسبورة لسه في أول ثانية، بنعيد رسمها بالمدد الحقيقية */
      var fresh = (typeof BB !== 'undefined' && BB.mountAt) ? (Date.now() - BB.mountAt < 1500) : false;
      if (fresh) render();
    }
  }
  /* المدد متضمّنة في الملف لكل الدروس. الملف الخارجي تحسين اختياري بس،
     وبنحاول نقراه على http(s) فقط — على file:// / WebView الـfetch بيطلع
     خطأ CORS في الكونسول من غير أي فايدة، فبنتخطاه بهدوء. */
  try {
    var httpish = /^https?:$/.test(String(location.protocol || ''));
    if (!httpish || typeof fetch !== 'function') return;
    fetch('./audio/durations.json')
      .then(function (r) { return r && r.ok ? r.json() : null; })
      .then(function (j) { if (j) apply(j); })
      .catch(function () {});
  } catch (e) {}
}

(function probeAudio() {
  if (window.TX_AUDIO && Object.keys(window.TX_AUDIO).length) { AUDIO_READY = true; AUDIO_CHECKED = true; loadDurations(); return; }
  var cached = null;
  try { cached = localStorage.getItem('tx.audio'); } catch (e) {}
  if (cached === '1') { AUDIO_READY = true; AUDIO_CHECKED = true; loadDurations(); return; }
  loadDurations();
  var probe = D.lessons[0];
  AUDIO_CHECKED = true;
  if (!probe || typeof Audio === 'undefined') return;
  var done = false;
  function finish(ok) {
    if (done) return;
    done = true;
    if (ok) AUDIO_READY = true;
    try { localStorage.setItem('tx.audio', ok ? '1' : '0'); } catch (e) {}
    if (ok && (route.name === 'subject' || route.name === 'account')) render();
  }
  try {
    var a = new Audio();
    a.preload = 'metadata';
    a.addEventListener('loadedmetadata', function () { finish(true); });
    a.addEventListener('error', function () { finish(false); });
    a.src = './audio/' + probe.id + '/1.mp3';
    setTimeout(function () { finish(false); }, 4000);
  } catch (e) { finish(false); }
})();

/* التسليم APK: الـshell محلي والكاش IndexedDB، فمفيش service worker ولا PWA.
   (اتشال بقرار المالك — الأوفلاين بيتحقق جوه الـAPK نفسه) */

checkStorage();
/* المحتوى بييجي من manifest قبل أول رسم — مفيش دروس مضمّنة في الملف */
(function bootContent() {
  if (!window.TXContent || !window.TXContent.init) { render(); return; }
  window.TXContent.init().then(function (cat) {
    window.TX_hydrate(cat);
    render();
  }).catch(function () {
    app.innerHTML = '<div class="screen"><div class="empty" style="margin-top:40px">' +
      '<span class="em-i">' + icon('book') + '</span><b>مش قادرين نحمّل المنهج</b>' +
      'اتأكد إن النت شغال، وجرّب تاني.' +
      '<div style="margin-top:14px"><button type="button" class="btn primary" id="bootRetry">جرّب تاني</button></div></div></div>';
    var b = document.getElementById('bootRetry');
    if (b) b.onclick = function () { location.reload(); };
  });
})();

/* استعادة جلسة مفتوحة بعد تحديث الصفحة */
(function restore() {
  var s = state.session;
  if (!s || s.submitted) return;
  if (!s.deadline) return;
  if (Date.now() > s.deadline) { submitSession(); render(); }
})();


/* ---------- الأوفلاين: تسجيل service worker ----------
   بيخلي التطبيق يفتح من غير نت بعد أول زيارة. فشل التسجيل مايوقفش التطبيق. */
(function () {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  });
})();

})();
