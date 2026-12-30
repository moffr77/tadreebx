/* ============================================================
   صفحة الكتاب — صور صفحات الوزارة كما هي (صفر OCR، صفر أخطاء نص)
   التحميل عند الطلب + كاش IndexedDB + تكبير/سحب/تنقّل
   ============================================================ */
var TX_PAGE_URLS = {};   /* lessonId -> [url,...] */
var TX_PAGE_BLOBS = {};  /* url -> objectURL */

function pageUrlsOf(l) {
  if (TX_PAGE_URLS[l.id]) return TX_PAGE_URLS[l.id];
  var pages = (Array.isArray(l.pages) ? l.pages : ((l.source && Array.isArray(l.source.pages)) ? l.source.pages : []));
  var out = pages.map(function (p) {
    var f = p.file || (p.n + '.jpg');
    /* النسخة الخفيفة أول — الموبايل بينزّل ٥ ميجا مش ١٦ (jpg أو webp حسب الكتاب) */
    var lo = /\.webp$/i.test(f) ? f.replace(/\.webp$/i, '_lo.webp') : f.replace(/\.jpg$/i, '_lo.jpg');
    return { n: p.n, src: 'pages/' + l.id + '/' + lo, hi: 'pages/' + l.id + '/' + f, full: f };
  });
  TX_PAGE_URLS[l.id] = out;
  return out;
}

function lessonPagesHtml(l, s) {
  var urls = pageUrlsOf(l);
  if (!urls.length) {
    return '<div class="empty" style="margin-top:26px"><span class="em-i">' + icon('book') + '</span>' +
      '<b>صور الصفحات لسه ما وصلتش</b>لما صور صفحات الكتاب تتحمّل، هتلاقيها هنا تقراها زي ما هي.</div>';
  }
  var src = (l.book || '') + (l.page ? ' · صفحة ' + arNum(l.page) : '');
  return '<div class="bookview">' +
      '<div class="bv-bar">' +
        '<button type="button" class="bv-close" id="pgClose">' + icon('right') + 'رجوع</button>' +
        '<button type="button" class="bv-close" id="pgAsk">' + icon('chat') + 'اسأل</button>' +
        '<span class="chip green">' + icon('book') + h(src || 'من الكتاب') + '</span>' +
        '<span class="chip" id="pgCount">صفحة ' + arNum(1) + ' من ' + arNum(urls.length) + ' صفحات</span>' +
        '<span class="chip" id="pgDl" hidden></span>' +
      '</div>' +
      '<div class="bv-ctl">' +
        '<button type="button" class="btn sm" id="pgPrev">' + icon('right') + 'السابقة</button>' +
        '<button type="button" class="btn sm z" id="pgZoomOut" aria-label="تصغير">−</button>' +
        '<button type="button" class="btn sm z" id="pgZoomIn" aria-label="تكبير">+</button>' +
        '<button type="button" class="btn sm" id="pgNext">التالية' + icon('left') + '</button>' +
      '</div>' +
      '<div class="bv-scroll">' +
        '<div class="bv-stage" id="pgStage">' +
          '<img id="pgImg" alt="" />' +
          '<div id="pgLoad" style="position:absolute;inset:0;display:grid;place-items:center;color:#9fb2d8;font-size:13px">بنجيب الصفحة…</div>' +
          '<div id="pgFail" hidden style="position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:18px;text-align:center;background:#0f1b33f2;color:#cfe0ff">' +
            '<b style="font-size:14px">الصفحة دي مش متحمّلة على الجهاز</b>' +
            '<span style="font-size:12px;color:#93a7cc">النت قطع؟ جرّب تاني، ولو لسه مش راضي هتفضل باقي الصفحات والشرح شغالين.</span>' +
            '<button type="button" class="btn sm" id="pgRetry">حاول تاني</button>' +
          '</div>' +
        '</div>' +
        '<p class="bv-hint">اسحب للتحريك · قرّب بإصبعين للتكبير</p>' +
      '</div>' +
    '</div>';
}

function bindPageViewer(l) {
  var urls = pageUrlsOf(l);
  var img = document.getElementById('pgImg');
  var stage = document.getElementById('pgStage');
  var load = document.getElementById('pgLoad');
  var fail = document.getElementById('pgFail');
  var count = document.getElementById('pgCount');
  var dl = document.getElementById('pgDl');
  if (!img || !stage || !urls.length) return;
  var cl = document.getElementById('pgClose');
  if (cl) cl.onclick = function () { go('#/lesson/' + l.id + '/read'); };
  /* التبويبات في دروس الصفحات مغطاة بشريط العرض (bookview z-index 30) — فالوصول للسؤال من هنا */
  var ask = document.getElementById('pgAsk');
  if (ask) ask.onclick = function () { go('#/lesson/' + l.id + '/ask'); };

  var i = 0, scale = 1, tx = 0, ty = 0;
  function apply() {
    img.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
  }
  function show(n) {
    i = Math.max(0, Math.min(urls.length - 1, n));
    var u = urls[i];
    if (count) count.textContent = 'صفحة ' + arNum(i + 1) + ' من ' + arNum(urls.length) + ' صفحات';
    if (fail) { fail.hidden = true; fail.style.display = 'none'; }
    if (load) { load.style.display = 'grid'; load.textContent = 'بنجيب الصفحة…'; }
    scale = 1; tx = 0; ty = 0; apply();
    window.TXContent.pageBlob(u.src).catch(function () {
      /* مفيش نسخة خفيفة؟ نجرب الأصلية قبل ما نستسلم */
      return u.hi && u.hi !== u.src ? window.TXContent.pageBlob(u.hi) : Promise.reject(new Error('no-page'));
    }).then(function (blobUrl) {
      img.onload = function () {
        if (stage && img.naturalWidth && img.naturalHeight) {
          stage.style.aspectRatio = img.naturalWidth + '/' + img.naturalHeight;
        }
        if (load) load.style.display = 'none';
      };
      img.src = blobUrl;
      if (img.complete && img.naturalWidth && stage) stage.style.aspectRatio = img.naturalWidth + '/' + img.naturalHeight;
      if (load) load.style.display = 'none';
    }).catch(function () {
      /* مش شاشة بيضا: مكان فاضي واضح + زرار محاولة، والدرس نفسه فاضل مقروء */
      if (load) load.style.display = 'none';
      if (fail) { fail.hidden = false; fail.style.display = 'flex'; }
    });
  }
  var startAt = 0;
  if (window.TX_PAGE_START) {
    for (var k = 0; k < urls.length; k++) { if (String(urls[k].n) === String(window.TX_PAGE_START)) { startAt = k; break; } }
    window.TX_PAGE_START = null;
  }
  show(startAt);

  /* ---------- حالة التنزيل: نسبة واضحة + محاولة تانية + الدرس يفضل مقروء ---------- */
  function setDl(txt, kind) {
    if (!dl) return;
    if (!txt) { dl.hidden = true; return; }
    dl.hidden = false;
    dl.textContent = txt;
    dl.className = 'chip' + (kind === 'fail' ? ' warn' : (kind === 'ok' ? ' green' : ''));
    dl.style.cursor = kind === 'fail' ? 'pointer' : 'default';
  }
  var dlDone = 0, dlFail = 0, dlRunning = false;
  function prefetchAll() {
    if (dlRunning) return;
    dlRunning = true; dlDone = 0; dlFail = 0;
    setDl('بينزل… ٠٪', 'run');
    var next = 0, active = 0;
    function tick() {
      if (next >= urls.length && active === 0) {
        dlRunning = false;
        if (dlFail && dlDone < urls.length) {
          setDl('التنزيل وقف — حاول تاني', 'fail');
          if (dl) dl.onclick = function () { prefetchAll(); };
        } else {
          setDl('متاحة بدون نت', 'ok');
          if (dl) dl.onclick = null;
        }
        return;
      }
      while (active < 3 && next < urls.length) {
        var u = urls[next++]; active++;
        window.TXContent.pageBlob(u.src).catch(function () {
          return u.hi && u.hi !== u.src ? window.TXContent.pageBlob(u.hi) : Promise.reject(new Error('x'));
        }).then(function () { dlDone++; }, function () { dlFail++; }).then(function () {
          active--;
          setDl('بينزل… ' + arNum(Math.round((dlDone + dlFail) / urls.length * 100)) + '٪', 'run');
          tick();
        });
      }
    }
    tick();
  }
  prefetchAll();

  var rt = document.getElementById('pgRetry');
  if (rt) rt.onclick = function () { show(i); prefetchAll(); };

  var p = document.getElementById('pgPrev'), nx = document.getElementById('pgNext');
  if (p) p.onclick = function () { show(i - 1); };
  if (nx) nx.onclick = function () { show(i + 1); };
  var zi = document.getElementById('pgZoomIn'), zo = document.getElementById('pgZoomOut');
  if (zi) zi.onclick = function () { scale = Math.min(4, scale * 1.35); apply(); };
  if (zo) zo.onclick = function () { scale = Math.max(1, scale / 1.35); if (scale === 1) { tx = 0; ty = 0; } apply(); };

  /* سحب */
  var drag = null;
  stage.addEventListener('pointerdown', function (e) {
    if (scale <= 1) { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, tx: tx, ty: ty }; return; }
    drag = { x: e.clientX, y: e.clientY, sx: e.clientX, tx: tx, ty: ty };
  });
  stage.addEventListener('pointermove', function (e) {
    if (!drag) return;
    tx = drag.tx + (e.clientX - drag.x);
    ty = drag.ty + (e.clientY - drag.y);
    apply();
  });
  stage.addEventListener('pointerup', function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.sx;
    if (scale <= 1 && Math.abs(dx) > 60) show(dx < 0 ? i + 1 : i - 1);
    drag = null;
  });
  stage.addEventListener('pointercancel', function () { drag = null; });

  /* تكبير بإصبعين */
  var pinch = null;
  stage.addEventListener('touchstart', function (e) {
    if (e.touches.length === 2) {
      pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    }
  }, { passive: true });
  stage.addEventListener('touchmove', function (e) {
    if (e.touches.length === 2 && pinch) {
      var d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      scale = Math.max(1, Math.min(4, scale * (d / pinch)));
      pinch = d; apply();
    }
  }, { passive: true });
  stage.addEventListener('touchend', function () { pinch = null; }, { passive: true });

  /* دبل تابات: تكبير/تصغير سريع حوالين مكان الضغط */
  var lastTap = 0, lastX = 0, lastY = 0;
  stage.addEventListener('pointerup', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var now = Date.now();
    if (now - lastTap < 320 && Math.abs(e.clientX - lastX) < 32 && Math.abs(e.clientY - lastY) < 32) {
      var rect = stage.getBoundingClientRect();
      if (scale > 1.05) { scale = 1; tx = 0; ty = 0; }
      else {
        scale = 2.4;
        tx = (rect.width / 2 - (e.clientX - rect.left)) * (scale - 1);
        ty = (rect.height / 2 - (e.clientY - rect.top)) * (scale - 1);
      }
      apply();
      lastTap = 0;
      return;
    }
    lastTap = now; lastX = e.clientX; lastY = e.clientY;
  });

  /* تحميل مسبق للصفحة اللي بعدها */
  if (urls[i + 1]) window.TXContent.pageBlob(urls[i + 1].src).catch(function () {});
}

/* عقد الواجهة: window.TX_OPEN_BOOK(lesson) بيفتح وضع القراءة */
window.TX_OPEN_BOOK = function (l) {
  if (!l || !l.id) return;
  state.bookOpen = l.id;
  go('#/lesson/' + l.id + '/page');
};
