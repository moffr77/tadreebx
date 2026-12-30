/* ============================================================
   97-audio-remote — صوت السبورة: ملفات محلية ./audio/<lesson>/<n>.mp3 جوّه التطبيق،
   وكاش IndexedDB لو الصوت اتجاب من قبل. مفيش سيرفر بعيد خلاص (REMOTE = null).
   الشاشة (31-board.js) ما تعرفش الفرق: نفس ./audio/<lesson>/<n>.mp3 ونفس التوقيت،
   والـsrc بيتظبط فورًا (مفيش انتظار)، ولو الملف مش موجود في الاتنين الشاشة تكمل نص عادي.
   ============================================================ */
(function () {
  /* الصوت: محلي أولًا (لو اتحطّ جوّه التطبيق)، وبعدين نفس المسار على GitHub Pages
     (TX_CONTENT_BASE). مفيش أي عنوان تاني — إعداد واحد في build.mjs. */
  var CB = String(window.TX_CONTENT_BASE || '').replace(/\/?$/, '/');
  var REMOTE = CB ? { base: CB + 'audio/', flat: false } : null;
  var DB = 'tx-audio-cache', STORE = 'files';
  var STATE = { mode: 'idle', lesson: '', step: '', phase: '', cached: 0, remoteHits: 0, misses: 0 };
  window.TX_AUDIO_STATE = STATE;

  var map = {};                     /* key -> blob URL (بيتحمّل عند الحاجة بس) */
  var ready = false;

  function parse(src) {
    var m = String(src || '').match(/audio\/([^\/?#]+)\/(\d+)\.mp3/);
    return m ? { l: m[1], n: m[2] } : null;
  }
  function remoteUrl(l, n) {
    if (!REMOTE) return null;
    return REMOTE.base + (REMOTE.flat ? (l + '__' + n + '.mp3') : (l + '/' + n + '.mp3'));
  }
  function key(l, n) { return l + ':' + n; }

  /* ---------- كاش IndexedDB ---------- */
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      try {
        var r = indexedDB.open(DB, 1);
        r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      } catch (e) { rej(e); }
    });
    return dbp;
  }
  function warm() {
    /* بنعرف بس إيه الملفات المخزّنة (مفاتيح) — من غير ما نحمّل أي بايت في الذاكرة.
       البايتات بتتحمّل لحظة ما الملف المحلي يفشل، وده الحالة الوحيدة اللي الكاش بيفيد فيها. */
    return db().then(function (d) {
      return new Promise(function (res) {
        try {
          var gk = d.transaction(STORE, 'readonly').objectStore(STORE).getAllKeys();
          gk.onsuccess = function () {
            var ks = gk.result || [];
            for (var i = 0; i < ks.length; i++) map[ks[i]] = map[ks[i]] || null;
            ready = true; res(true);
          };
          gk.onerror = function () { ready = true; res(false); };
        } catch (e) { ready = true; res(false); }
      });
    }).catch(function () { ready = true; return false; });
  }
  var warmP = warm();

  function cacheGet(l, n) {
    var k = key(l, n);
    return warmP.then(function () {
      if (!(k in map)) return null;                 /* مش مخزّن أصلًا */
      if (map[k]) return map[k];                    /* عندنا الـblob URL جاهز */
      return db().then(function (d) {
        return new Promise(function (res) {
          try {
            var g = d.transaction(STORE, 'readonly').objectStore(STORE).get(k);
            g.onsuccess = function () {
              if (!g.result) return res(null);
              try { map[k] = URL.createObjectURL(g.result); } catch (e) { return res(null); }
              res(map[k]);
            };
            g.onerror = function () { res(null); };
          } catch (e) { res(null); }
        });
      });
    }).catch(function () { return null; });
  }
  function cachePut(l, n, blob) {
    return db().then(function (d) {
      return new Promise(function (res) {
        try {
          var t = d.transaction(STORE, 'readwrite');
          t.objectStore(STORE).put(blob, key(l, n));
          t.oncomplete = function () {
            try { map[key(l, n)] = URL.createObjectURL(blob); } catch (e) {}
            STATE.cached++; res(true);
          };
          t.onerror = function () { res(false); };
        } catch (e) { res(false); }
      });
    }).catch(function () { return false; });
  }

  /* ---------- اعتراض src و play ---------- */
  var proto = window.HTMLMediaElement && window.HTMLMediaElement.prototype;
  var desc = proto && Object.getOwnPropertyDescriptor(proto, 'src');
  var playDesc = proto && proto.play;
  if (!desc || !desc.set) return;

  /* نعرف إن الشاشة عايزة تشغّل، عشان نكمّل تلقائيًا لو الملف المحلي فشل */
  if (playDesc) {
    proto.play = function () {
      this.__txWantPlay = true;
      return playDesc.apply(this, arguments);
    };
  }

  function hook(el) {
    if (el.__txHooked) return;
    el.__txHooked = true;
    el.addEventListener('error', function () {
      var t = el.__tx;
      if (!t) return;
      if (t.phase === 'local') {
        /* الملف المحلي مش موجود: نشوف الكاش الأول (بدون شبكة)، وبعده الريموت */
        cacheGet(t.l, t.n).then(function (url) {
          if (url) {
            t.phase = 'cache'; STATE.mode = 'cache'; STATE.phase = 'cache';
            desc.set.call(el, url);
            try { el.load(); } catch (e) {}
            if (el.__txWantPlay) { try { var p2 = el.play(); if (p2 && p2.catch) p2.catch(function () {}); } catch (e) {} }
            return;
          }
          var ru = remoteUrl(t.l, t.n);
          if (!ru) { t.phase = 'failed'; STATE.mode = 'failed'; STATE.phase = 'failed'; STATE.misses++; return; }
          t.phase = 'remote'; STATE.mode = 'remote'; STATE.phase = 'remote'; STATE.remoteHits++;
          desc.set.call(el, ru);
          try { el.load(); } catch (e) {}
          if (el.__txWantPlay) { try { var pr = el.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {} }
        });
        return;
      }
      if (t.phase === 'cache') {
        var ru2 = remoteUrl(t.l, t.n);
        if (!ru2) { t.phase = 'failed'; STATE.mode = 'failed'; STATE.phase = 'failed'; STATE.misses++; return; }
        t.phase = 'remote'; STATE.mode = 'remote'; STATE.phase = 'remote'; STATE.remoteHits++;
        desc.set.call(el, ru2);
        try { el.load(); } catch (e) {}
        if (el.__txWantPlay) { try { var pc = el.play(); if (pc && pc.catch) pc.catch(function () {}); } catch (e) {} }
        return;
      }
      if (t.phase === 'remote') {
        t.phase = 'failed'; STATE.mode = 'failed'; STATE.phase = 'failed'; STATE.misses++;
        try { el.dispatchEvent(new CustomEvent('tx-audio-failed', { detail: { lesson: t.l, step: t.n }, bubbles: true })); } catch (e) {}
      }
    });
    el.addEventListener('playing', function () {
      var t = el.__tx;
      if (!t) return;
      if (t.phase === 'remote') {
        STATE.phase = 'remote-playing';
        /* أول تشغيل ناجح من بعيد: نزّل الملف واخزنه للاستخدام أوفلاين */
        fetch(remoteUrl(t.l, t.n)).then(function (r) { return r.ok ? r.blob() : null; })
          .then(function (b) { if (b) cachePut(t.l, t.n, b); }).catch(function () {});
        /* الشاشة بتحط «بدون صوت» أول ما الملف المحلي يفشل — نشيلها لما الصوت يشتغل */
        var s = document.getElementById('bbState');
        if (s && /بدون صوت/.test(s.textContent || '')) s.textContent = '';
      } else if (t.phase === 'cache') {
        STATE.phase = 'cache-playing';
      } else {
        STATE.phase = 'local-playing';
      }
    });
  }

  Object.defineProperty(proto, 'src', {
    configurable: true,
    enumerable: desc.enumerable,
    get: function () { return desc.get.call(this); },
    set: function (v) {
      var p = parse(v);
      if (!p) { desc.set.call(this, v); return; }
      hook(this);
      this.__tx = { l: p.l, n: p.n, phase: 'local' };
      STATE.lesson = p.l; STATE.step = p.n;
      STATE.mode = 'local'; STATE.phase = 'local';
      desc.set.call(this, v);
    }
  });

  /* ---------- اسم زرار لون السبورة يبقى واضح ----------
     الشاشة بتكتب «خضرا» / «بيضا» لوحدها (ده مفتاح لون السبورة، مش نص تجريبي)،
     بس الاسم لوحده ملخبط. بنضيف كلمة «سبورة» قدامه من غير ما نلمس ملف الشاشة. */
  function labelBoardTheme() {
    var t = document.getElementById('bbThemeTxt');
    if (!t) return;
    var v = (t.textContent || '').trim();
    if (v === 'خضرا') t.textContent = 'سبورة خضرا';
    else if (v === 'بيضا') t.textContent = 'سبورة بيضا';
  }
  try {
    new MutationObserver(labelBoardTheme).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  } catch (e) {}

  /* «بيتشرح بالصوت» ما تظهرش لو مفيش صوت فعلاً */
  var audioProbe = {};
  function audioExistsFor(lid) {
    /* المدد في TX_DUR مش دليل إن الملفات موجودة — بنسأل الشبكة/الملف نفسه مرة واحدة */
    if (audioProbe[lid] !== undefined) return audioProbe[lid];
    audioProbe[lid] = null;
    try {
      fetch('./audio/' + lid + '/1.mp3', { method: 'HEAD' }).then(function (r) {
        audioProbe[lid] = r.ok;
        fixSoundLabel();
      }).catch(function () { audioProbe[lid] = false; fixSoundLabel(); });
    } catch (e) { audioProbe[lid] = false; }
    return null;
  }
  function fixSoundLabel() {
    var st = document.getElementById('bbState');
    if (!st) return;
    var lid = STATE.lesson || '';
    if (!lid) { var m = /lesson\/([^\/]+)/.exec(location.hash || ''); lid = m ? m[1] : ''; }
    if (!lid) return;
    if (audioExistsFor(lid) === false && /بيتشرح بالصوت/.test(st.textContent || '')) {
      st.textContent = 'بدون صوت — الشرح مكتوب على السبورة';
    }
  }
  try {
    new MutationObserver(fixSoundLabel).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  } catch (e) {}

  /* ---------- أدوات للمراجعة والاختبار ---------- */
  window.TX_AUDIO = {
    remoteUrl: remoteUrl,
    ready: function () { return warmP; },
    cacheGet: cacheGet,
    cacheClear: function () {
      return db().then(function (d) {
        return new Promise(function (res) {
          try {
            var t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).clear();
            t.oncomplete = function () { map = {}; STATE.cached = 0; res(true); };
          } catch (e) { res(false); }
        });
      }).catch(function () { return false; });
    },
    state: function () { return STATE; }
  };
})();
