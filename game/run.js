/* ركض سريع — TadreebX · بنك 588 سؤال · 33 درس */
var BANK={"lessons":[]};
/* ==========================================================================
   ركض سريع — لعبة عدّاء ثلاثي الحارات · TadreebX
   كل الأرقام اللي في التقرير بتطلع من الكود ده أو من DOM.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- هندسة الشاشة (ثابتة ٣٩٠×٨٤٤) ---------- */
  var W = 390, H = 844;
  var HORIZON = 253;          /* خط الأفق */
  var CX = 195;               /* نص الشاشة */
  var SCALE_M = 117;          /* مقياس المسافة عند عمق الماسكوت */
  var Z_M = 10;               /* عمق الماسكوت */
  var F = SCALE_M * Z_M;      /* البعد البؤري = 1170 */
  var CAM_Y = (0.42 * H) / SCALE_M;  /* ارتفاع الكاميرا بوحدات الحارة = 3.03 */
  var Z_NEAR = 6, Z_FAR = 30;
  var T_BASE = 10000;         /* ١٠ ثواني أساسي */
  var T_MIN = 10000, T_MAX = 15000;
  /* 8 + (حروف السؤال + أطول اختيار) / 20 ثانية، بين ١٠ و١٥ */
  function timeFor(q) {
    var longest = 0;
    for (var i = 0; i < q.opts.length; i++) longest = Math.max(longest, q.opts[i].t.length);
    var ms = 8000 + (q.stem.length + longest) * 50;
    return Math.max(T_MIN, Math.min(T_MAX, ms));
  }
  var GAP_MS = 620;           /* فاصل بين السؤال واللي بعده */
  var MAX_Q = 12;             /* أقصى عدد أسئلة في التحدي الواحد */
  var SPEED = 9.5;            /* سرعة الطريق (وحدة/ثانية) */

  var LETTERS = ['أ', 'ب', 'ج'];

  function sx(x, z) { return CX + (x * F) / z; }
  function sy(z) { return HORIZON + (CAM_Y * F) / z; }

  /* ---------- أدوات ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function arNum(n) {
    return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
  }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------- عناصر ---------- */
  var cv = $('cv'), ctx = cv.getContext('2d');
  var stage = $('stage');
  var gatesBox = $('gates');
  var hud = $('hud'), panel = $('panel'), startEl = $('start');
  var scoreN = $('scoreN'), heartsEl = $('hearts');
  var qText = $('qText'), qOpts = $('qOpts');
  var cbName = $('cbName');

  /* ---------- البنك ---------- */
  var LESSONS = BANK.lessons;
  /* بنك فاضي = الأسئلة لسه بتتولّد: رسالة محترمة بدل شاشة مكسورة */
  if (!LESSONS.length) {
    if (startEl) {
      startEl.classList.remove('hide');
      startEl.innerHTML = '<div style="padding:34px 22px;text-align:center">' +
        '<div style="font-size:46px">🏃</div>' +
        '<div style="margin-top:12px;font:700 17px/1.8 system-ui,sans-serif;color:#e5e7eb">الأسئلة بتنزل قريب</div>' +
        '<div style="margin-top:8px;font:400 13.5px/1.9 system-ui,sans-serif;color:#9aa4b2;max-width:300px;margin-inline:auto">' +
        'بنولّد أسئلة اللعبة من كتب الوزارة وبنراجعها قبل ما تنزل. لحد ساعتها ذاكر من الدروس والسبورة.</div></div>';
    }
    return;
  }
  var byId = {};
  LESSONS.forEach(function (l) { byId[l.id] = l; });

  /* ---------- الحالة ---------- */
  var S = {
    screen: 'start',
    lessonId: null,
    queue: [],
    qi: 0,
    score: 0,
    hearts: 3,
    streak: 0,
    bestStreak: 0,
    ok: 0,
    no: 0,
    lane: 1,
    px: 0,           /* موضع الماسكوت الأفقي بوحدات الحارة */
    gateZ: Z_FAR,
    tq: 0,           /* زمن السؤال الحالي بالملي ثانية */
    qtMs: T_BASE,    /* الزمن الكلي للسؤال الحالي */
    travel: 0,
    running: false,
    paused: false,
    frozen: false,
    resolving: false,
    gapT: 0,
    tilt: 0
  };

  /* ---------- مقياس الشاشة ----------
     أقل من ٧٠٠px: مسرح ٣٩٠×٨٤٤ زي ما هو.
     ٧٠٠px وأكتر: مسرح بعرض الشاشة (بحد أقصى ٩٦٠) وبطولها الكامل. */
  var WIDE_MIN = 700, WIDE_MAX = 960;

  function layout(w, h) {
    W = w; H = h;
    HORIZON = Math.round(0.30 * h);
    CX = w / 2;
    SCALE_M = 0.335 * w;   /* عرض الطريق اتوسّع ~12% */
    Z_M = 10;
    F = SCALE_M * Z_M;
    CAM_Y = (0.42 * h) / SCALE_M;
  }

  function setSizes(o) {
    for (var k in o) stage.style.setProperty('--' + k, o[k] + 'px');
  }

  function fit() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var scale = 1;
    if (vw < WIDE_MIN) {
      scale = Math.min(vw / 390, vh / 844);
      stage.style.width = '390px';
      stage.style.height = '844px';
      stage.style.marginLeft = '-195px';
      stage.style.marginTop = '-422px';
      stage.style.transform = 'scale(' + scale + ')';
      stage.style.setProperty('--u', '1');
      stage.classList.remove('wide');
      setSizes({gw:125, gt:16, gl:22, gc:32, qt:16, ot:12.5, opv:6, pw:312, ptop:50});
      layout(390, 844);
    } else {
      var sw = Math.min(WIDE_MAX, vw), sh = vh;
      stage.style.width = sw + 'px';
      stage.style.height = sh + 'px';
      stage.style.marginLeft = (-sw / 2) + 'px';
      stage.style.marginTop = (-sh / 2) + 'px';
      stage.style.transform = 'none';
      stage.style.setProperty('--u', Math.min(2, sw / 390).toFixed(3));
      /* عرض البوابة مربوط بعرض الحارة: ٠٫٣٠ × عرض المسرح، وبنسيب فرجة صغيرة */
      stage.classList.add('wide');
      setSizes({gw:Math.round(sw * 0.32), gt:30, gl:34, gc:54, qt:28, ot:20, opv:9, pw:Math.min(720, sw - 32), ptop:24});
      layout(sw, sh);
    }
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    document.body.style.background = 'linear-gradient(to bottom,#cfe6f4 0px,#b3d2e8 ' +
      Math.round(HORIZON * 0.55) + 'px,#a9c9e2 ' + HORIZON + 'px,#efe6cf ' + HORIZON +
      'px,#e8dcc0 ' + H + 'px)';
    var dpr = Math.min(3, (window.devicePixelRatio || 1) * scale);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', fit);
  fit();

  /* ======================================================================
     الرسم
     ====================================================================== */
  var BOOK_COLORS = ['#e86fa8', '#4fc3c0', '#f2c14e', '#5b7fd4', '#8ac45c', '#f08a5d', '#b07fd6', '#f4e3b2'];
  var BOOK_EDGE = ['#c9528a', '#3aa5a2', '#d8a63a', '#4566b8', '#6ea844', '#d06f45', '#9463bd', '#e0cf9c'];

  function drawSky() {
    var g = ctx.createLinearGradient(0, 0, 0, HORIZON);
    g.addColorStop(0, '#cfe6f4');
    g.addColorStop(0.55, '#b3d2e8');
    g.addColorStop(1, '#a9c9e2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, HORIZON + 2);
  }

  function drawGround() {
    var g = ctx.createLinearGradient(0, HORIZON, 0, H);
    g.addColorStop(0, '#efe6cf');
    g.addColorStop(1, '#e8dcc0');
    ctx.fillStyle = g;
    ctx.fillRect(0, HORIZON, W, H - HORIZON);
  }

  /* ضباب خفيف عند خط الأفق عشان الخط ما يبقاش حاد */
  function drawHaze() {
    var g = ctx.createLinearGradient(0, HORIZON - 54, 0, HORIZON + 26);
    g.addColorStop(0, 'rgba(188,214,232,0)');
    g.addColorStop(0.62, 'rgba(196,220,236,.55)');
    g.addColorStop(1, 'rgba(226,232,224,.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, HORIZON - 54, W, 80);
  }

  function drawRoad() {
    var zn = Z_NEAR, zf = 420;
    /* الأسفلت (لافندر) */
    ctx.beginPath();
    ctx.moveTo(sx(-1.5, zn), sy(zn));
    ctx.lineTo(sx(1.5, zn), sy(zn));
    ctx.lineTo(sx(1.5, zf), sy(zf));
    ctx.lineTo(sx(-1.5, zf), sy(zf));
    ctx.closePath();
    var g = ctx.createLinearGradient(0, sy(zf), 0, sy(zn));
    g.addColorStop(0, '#ddd9e8');
    g.addColorStop(1, '#d3cee2');
    ctx.fillStyle = g;
    ctx.fill();

    /* حارات فاتحة شوية في النص */
    ctx.beginPath();
    ctx.moveTo(sx(-1.42, zn), sy(zn));
    ctx.lineTo(sx(1.42, zn), sy(zn));
    ctx.lineTo(sx(1.42, zf), sy(zf));
    ctx.lineTo(sx(-1.42, zf), sy(zf));
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.fill();

    /* خطوط الحارات */
    var bounds = [-1.5, -0.5, 0.5, 1.5];
    for (var i = 0; i < bounds.length; i++) {
      var x = bounds[i];
      var th = (i === 0 || i === bounds.length - 1) ? 0.042 : 0.028;
      ctx.beginPath();
      ctx.moveTo(sx(x - th, zn), sy(zn));
      ctx.lineTo(sx(x + th, zn), sy(zn));
      ctx.lineTo(sx(x + th, zf), sy(zf));
      ctx.lineTo(sx(x - th, zf), sy(zf));
      ctx.closePath();
      ctx.fillStyle = (i === 0 || i === bounds.length - 1) ? '#4b3fb0' : 'rgba(75,63,176,.75)';
      ctx.fill();
    }

    /* الأرصفة: شرايط حمرا/بيضا متحركة */
    var dash = 1.15, gapv = 1.15, span = dash + gapv;
    var off = S.travel % span;
    var z0 = zn - off;
    for (var k = 0; k < 40; k++) {
      var za = z0 + k * span;
      var zb = za + dash;
      if (zb <= zn || za >= 200) continue;
      var a = Math.max(za, zn), b = Math.min(zb, 200);
      var col = (k % 2 === 0) ? 'rgba(224,75,75,.85)' : 'rgba(253,250,240,.9)';
      for (var s = -1; s <= 1; s += 2) {
        ctx.beginPath();
        ctx.moveTo(sx(s * 1.5, a), sy(a));
        ctx.lineTo(sx(s * 1.58, a), sy(a));
        ctx.lineTo(sx(s * 1.58, b), sy(b));
        ctx.lineTo(sx(s * 1.5, b), sy(b));
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
      }
    }
  }

  /* كومة كتب عند مسافة z على جنب الطريق */
  function drawStack(z, side, seed) {
    var s = F / z;
    if (s > 900) return;
    var x = side * (2.35 + ((seed * 37) % 100) / 160);
    var bx = sx(x, z), by = sy(z);
    var u = s / SCALE_M;
    var n = 2 + (seed % 3);
    var wBase = 92 * u, hBase = 15 * u;
    if (wBase < 2) return;
    ctx.save();
    /* ظل */
    ctx.fillStyle = 'rgba(60,50,90,.10)';
    ctx.beginPath();
    ctx.ellipse(bx, by + 2 * u, wBase * 0.55, 6 * u, 0, 0, 7);
    ctx.fill();
    var y = by;
    for (var i = 0; i < n; i++) {
      var ci = (seed + i * 3) % BOOK_COLORS.length;
      var w = wBase * (0.86 + ((seed + i * 7) % 5) / 18);
      var h = hBase * (0.85 + ((seed + i * 11) % 4) / 12);
      var dx = ((seed + i * 13) % 7 - 3) * 1.6 * u;
      var x0 = bx - w / 2 + dx;
      ctx.fillStyle = BOOK_COLORS[ci];
      roundRect(x0, y - h, w, h, 2.2 * u);
      ctx.fill();
      /* كعب الكتاب */
      ctx.fillStyle = BOOK_EDGE[ci];
      roundRect(x0, y - h, Math.max(2, 4.5 * u), h, 1.6 * u);
      ctx.fill();
      /* صفحات */
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.fillRect(x0 + w * 0.12, y - h * 0.72, w * 0.82, Math.max(0.7, h * 0.14));
      y -= h;
    }
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawScenery() {
    /* خلفية بعيدة ثابتة */
    for (var i = 0; i < 8; i++) {
      drawStack(95 + i * 4, -1, 40 + i);
      drawStack(95 + i * 4, 1, 47 + i);
    }
    /* الكتب المتحركة */
    var span = 7;
    var off = S.travel % span;
    var base = Math.floor(S.travel / span);
    var list = [];
    for (var k = 0; k < 14; k++) {
      var z = Z_NEAR + k * span - off;
      if (z < Z_NEAR - 0.5) continue;
      list.push({ z: z, side: -1, seed: base + k * 2 });
      list.push({ z: z, side: 1, seed: base + k * 2 + 1 });
    }
    list.sort(function (a, b) { return b.z - a.z; });
    for (var j = 0; j < list.length; j++) drawStack(list[j].z, list[j].side, list[j].seed);
  }

  /* الماسكوت */
  function drawMascot(z, wx, tilt, t) {
    var s = F / z, u = s / SCALE_M;
    var x = sx(wx, z), y = sy(z);
    var bob = Math.sin(t * 13) * 2.2 * u;
    var bw = 60 * u, bh = 53 * u;
    ctx.save();
    /* ظل */
    ctx.fillStyle = 'rgba(50,40,90,.18)';
    ctx.beginPath();
    ctx.ellipse(x, y + 1 * u, bw * 0.52, 8 * u, 0, 0, 7);
    ctx.fill();

    ctx.translate(x, y - bh * 0.42 + bob);
    ctx.rotate(tilt * 0.18);

    /* رجلين */
    ctx.fillStyle = '#5748c2';
    var legSwing = Math.sin(t * 13) * 3 * u;
    ctx.beginPath(); ctx.ellipse(-bw * 0.2, bh * 0.44 + legSwing, 7 * u, 5 * u, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(bw * 0.2, bh * 0.44 - legSwing, 7 * u, 5 * u, 0, 0, 7); ctx.fill();

    /* ودان */
    ctx.fillStyle = '#6353cf';
    ctx.beginPath(); ctx.arc(-bw * 0.29, -bh * 0.38, 11 * u, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(bw * 0.29, -bh * 0.38, 11 * u, 0, 7); ctx.fill();

    /* الجسم */
    var g = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
    g.addColorStop(0, '#7a68e0');
    g.addColorStop(1, '#6353cf');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, bw * 0.5, bh * 0.5, 0, 0, 7);
    ctx.fill();

    /* دراعات */
    var armSwing = Math.sin(t * 13) * 0.5;
    ctx.fillStyle = '#6b5bd6';
    ctx.save(); ctx.translate(-bw * 0.5, bh * 0.02); ctx.rotate(-0.5 - armSwing);
    ctx.beginPath(); ctx.ellipse(-3 * u, 0, 9 * u, 6 * u, 0, 0, 7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(bw * 0.5, bh * 0.02); ctx.rotate(0.5 + armSwing);
    ctx.beginPath(); ctx.ellipse(3 * u, 0, 9 * u, 6 * u, 0, 0, 7); ctx.fill(); ctx.restore();

    /* عيون */
    var ex = 12 * u, ey = -bh * 0.14, er = 10 * u;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-ex, ey, er, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(ex, ey, er, 0, 7); ctx.fill();
    ctx.fillStyle = '#241f3d';
    var look = Math.max(-1, Math.min(1, tilt)) * 2.2 * u;
    ctx.beginPath(); ctx.arc(-ex + look, ey + 1.4 * u, er * 0.48, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(ex + look, ey + 1.4 * u, er * 0.48, 0, 7); ctx.fill();
    ctx.restore();
  }

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    drawSky();
    drawGround();
    drawHaze();
    drawRoad();
    drawScenery();
    var mz = (S.screen === 'start') ? 15 : Z_M;
    var wx = (S.screen === 'start') ? 0 : S.px;
    drawMascot(mz, wx, S.tilt, t);
  }

  /* ======================================================================
     البوابات (DOM)
     ====================================================================== */
  var gateEls = [];
  function buildGates() {
    gatesBox.innerHTML = '';
    gateEls = [];
    for (var i = 0; i < 3; i++) {
      var g = document.createElement('div');
      g.className = 'gate';
      g.innerHTML = '<div class="gp"></div><div class="gb"><div class="gl"></div><div class="gh"></div></div>';
      gatesBox.appendChild(g);
      gateEls.push({ el: g, letter: g.querySelector('.gl'), hint: g.querySelector('.gh'), board: g.querySelector('.gb') });
    }
  }
  buildGates();

  function updateBar(p) {
    var bar = $('tbarFill');
    if (!bar) return;
    bar.style.width = ((1 - p) * 100).toFixed(1) + '%';
    bar.className = (1 - p) < 0.3 ? 'low' : '';
  }

  function placeGates() {
    var k = Z_M / S.gateZ;
    for (var i = 0; i < 3; i++) {
      var g = gateEls[i];
      var laneX = [1, 0, -1][i];
      var x = sx(laneX, S.gateZ);
      var y = sy(S.gateZ);
      g.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + k.toFixed(3) + ')';
      g.el.style.opacity = S.gateZ > 26 ? '0' : '1';
    }
  }

  /* ======================================================================
     شاشة البداية
     ====================================================================== */
  function pickDefaultLesson() {
    var saved = null;
    try { saved = localStorage.getItem('txrun.lastLesson'); } catch (e) {}
    if (saved && byId[+saved]) return byId[+saved];
    return LESSONS[0];
  }

  function setLesson(l) {
    S.lessonId = l.id;
    try { localStorage.setItem('txrun.lastLesson', String(l.id)); } catch (e) {}
    cbName.textContent = l.t;
    cbName.setAttribute('data-sub', l.s);
  }

  /* ======================================================================
     الالعب
     ====================================================================== */
  function buildQueue(lesson) {
    var qs = shuffle(lesson.q).slice(0, MAX_Q);
    return qs.map(function (q) {
      var others = [0, 1, 2, 3].filter(function (i) { return i !== q.c; });
      others = shuffle(others).slice(0, 2);
      var slots = shuffle([q.c, others[0], others[1]]);
      var opts = slots.map(function (idx) {
        return { t: q.o[idx], ok: idx === q.c };
      });
      var longest = 0;
      for (var i = 0; i < opts.length; i++) longest = Math.max(longest, opts[i].t.length);
      return { stem: q.s, opts: opts, ev: q.e, x: q.x || '', p: q.p, short: longest < 25 };
    });
  }

  function showQuestion() {
    var q = S.queue[S.qi];
    $('qHint').classList.toggle('hide', S.qi > 0);
    qText.textContent = q.stem;
    if (q.short) {
      /* اختيارات قصيرة: البوابات كفاية، مش بنكررها فوق */
      qOpts.innerHTML = '';
      qOpts.classList.add('hide');
    } else {
      qOpts.classList.remove('hide');
      var html = '';
      for (var i = 0; i < 3; i++) {
        html += '<div class="opt" data-l="' + i + '"><span class="lt">' + LETTERS[i] + '</span>' +
                '<span class="tx">' + esc(q.opts[i].t) + '</span></div>';
      }
      qOpts.innerHTML = html;
    }
    for (var j = 0; j < 3; j++) {
      gateEls[j].letter.textContent = LETTERS[j];
      gateEls[j].hint.textContent = q.opts[j].t;
      gateEls[j].board.className = 'gb' + (q.short ? ' short' : '');
    }
    S.qtMs = timeFor(q);
    S.gateZ = Z_FAR;
    S.tq = 0;
    var b0 = $('tbarFill');
    if (b0) { b0.style.width = '100%'; b0.className = ''; }
    S.resolving = false;
    placeGates();
  }

  function esc(s) {
    return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; });
  }

  function startRun() {
    var lesson = byId[S.lessonId] || pickDefaultLesson();
    S.queue = buildQueue(lesson);
    S.qi = 0; S.score = 0; S.hearts = 3; S.streak = 0; S.bestStreak = 0;
    S.ok = 0; S.no = 0; S.lane = 1; S.px = 0; S.travel = 0;
    S.paused = false; S.resolving = false; S.gapT = 0;
    S.screen = 'play';
    startEl.classList.add('hide');
    hud.classList.remove('hide');
    panel.classList.remove('hide');
    gatesBox.classList.remove('hide');
    $('tapR').classList.remove('hide');
    $('tapL').classList.remove('hide');
    $('end').classList.add('hide');
    $('explain').classList.add('hide');
    $('pause').classList.add('hide');
    updateHud();
    showQuestion();
  }

  function updateHud() {
    scoreN.textContent = arNum(S.score);
    var hs = heartsEl.children;
    for (var i = 0; i < hs.length; i++) {
      hs[i].className = i < S.hearts ? 'on' : 'off';
    }
  }

  function moveLane(dir) {
    if (S.screen !== 'play' || S.paused || S.resolving) return;
    var n = S.lane + dir;
    if (n < 0) n = 0;
    if (n > 2) n = 2;
    if (n === S.lane) return;
    S.lane = n;
    S.tilt = dir;
    setTimeout(function () { S.tilt = 0; }, 220);
  }
  function laneXOf(l) { return [1, 0, -1][l]; }

  /* ---------- الحكم على الإجابة ---------- */
  function resolve() {
    if (S.resolving) return;
    S.resolving = true;
    var q = S.queue[S.qi];
    var ok = q.opts[S.lane].ok;
    gateEls[S.lane].board.classList.add(ok ? 'ok' : 'bad');
    if (!ok) {
      for (var i = 0; i < 3; i++) if (q.opts[i].ok) gateEls[i].board.classList.add('ok');
    }
    if (ok) {
      var gain = 60 + 10 * Math.min(S.streak, 5);
      S.score += gain;
      S.streak++;
      if (S.streak > S.bestStreak) S.bestStreak = S.streak;
      S.ok++;
      updateHud();
      toast('+' + arNum(gain), true);
      setTimeout(function () { if (S.screen === 'play') nextQuestion(); }, GAP_MS);
    } else {
      S.hearts--;
      S.streak = 0;
      S.no++;
      updateHud();
      toast('غلط', false);
      setTimeout(showExplain, 620);
    }
  }

  function toast(txt, good) {
    var t = $('toast');
    t.textContent = txt;
    t.className = 'show ' + (good ? 'good' : 'bad');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.className = ''; }, 900);
  }

  function showExplain() {
    var q = S.queue[S.qi];
    var right = q.opts.filter(function (o) { return o.ok; })[0];
    $('exAnswer').textContent = right.t;
    /* الشرح المكتوب لو موجود، والاقتباس سطر صغير تحته */
    if (q.x) {
      $('exWhy').textContent = q.x;
      $('exWhy').classList.remove('hide');
    } else {
      $('exWhy').classList.add('hide');
    }
    $('exEv').textContent = q.ev ? '«' + q.ev + '»' : '';
    $('exSrc').classList.toggle('hide', !q.ev);
    $('exPage').textContent = q.p ? 'صفحة ' + arNum(q.p) : '';
    $('exBtn').textContent = S.hearts <= 0 ? 'شوف النتيجة' : 'كمّل الجري';
    $('explain').classList.remove('hide');
  }

  function nextQuestion() {
    S.qi++;
    if (S.qi >= S.queue.length) { endRun(); return; }
    showQuestion();
  }

  function endRun() {
    S.screen = 'end';
    S.running = false;
    var acc = (S.ok + S.no) ? Math.round((S.ok / (S.ok + S.no)) * 100) : 0;
    $('endScore').textContent = arNum(S.score);
    $('endOk').textContent = arNum(S.ok);
    $('endNo').textContent = arNum(S.no);
    $('endAcc').textContent = arNum(acc) + '٪';
    $('endStreak').textContent = arNum(S.bestStreak);
    var key = 'txrun.best.' + S.lessonId;
    var best = 0;
    try { best = +(localStorage.getItem(key) || 0); } catch (e) {}
    if (S.score > best) {
      best = S.score;
      try { localStorage.setItem(key, String(best)); } catch (e) {}
      $('endBestLine').textContent = 'أحسن نتيجة جديدة!';
    } else {
      $('endBestLine').textContent = 'أحسن نتيجة قبل كده: ' + arNum(best);
    }
    $('endWhy').textContent = S.hearts <= 0 ? 'خلصت القلوب التلاتة' : 'خلصت أسئلة التحدي';
    hud.classList.add('hide');
    panel.classList.add('hide');
    gatesBox.classList.add('hide');
    $('tapR').classList.add('hide');
    $('tapL').classList.add('hide');
    $('explain').classList.add('hide');
    $('end').classList.remove('hide');
  }

  /* ======================================================================
     الحلقة
     ====================================================================== */
  var last = 0, tAll = 0, lastFrameAt = 0;
  function loop(ts) { requestAnimationFrame(loop); tick(ts); }
  function tick(ts) {
    if (!last) last = ts;
    var dt = Math.max(0, Math.min(0.05, (ts - last) / 1000));
    last = ts;
    lastFrameAt = ts;
    tAll += dt;

    /* حركة الماسكوت بين الحارات */
    var target = laneXOf(S.lane);
    S.px += (target - S.px) * Math.min(1, dt * 16);

    if (S.screen === 'play' && !S.paused && !S.frozen) {
      S.travel += SPEED * dt;
      if (!S.resolving) {
        S.tq += dt * 1000;
        var p = Math.max(0, Math.min(1, S.tq / S.qtMs));
        updateBar(p);
        S.gateZ = Z_FAR - (Z_FAR - Z_M) * p;
        placeGates();
        if (p >= 1) resolve();
      }
    }
    draw(tAll);
  }
  requestAnimationFrame(loop);
  /* شبكة أمان: لو الـwebview بيخنق requestAnimationFrame، بنحرك اللعبة بمؤقت */
  setInterval(function () {
    var n = (window.performance && performance.now) ? performance.now() : Date.now();
    if (n - lastFrameAt > 250) tick(n);
  }, 33);

  /* ======================================================================
     التحكم
     ====================================================================== */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { moveLane(1); e.preventDefault(); }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { moveLane(-1); e.preventDefault(); }
    if (e.key === 'Escape' && S.screen === 'play') togglePause();
  });

  /* دوس على بوابة أو على نص الشاشة → الماسكوت يروح هناك */
  function tapAt(cx, cy) {
    if (S.screen !== 'play' || S.paused || S.resolving) return;
    var r = stage.getBoundingClientRect();
    var k = r.width / W;
    var x = (cx - r.left) / k, y = (cy - r.top) / k;
    var gy = sy(S.gateZ);
    if (y > gy - 120 && y < gy + 46) {
      var best = 0, bd = 1e9;
      for (var i = 0; i < 3; i++) {
        var d = Math.abs(x - sx([1, 0, -1][i], S.gateZ));
        if (d < bd) { bd = d; best = i; }
      }
      S.lane = best;
      return;
    }
    moveLane(x > CX ? -1 : 1);
  }

  /* الحارة اللي تحت نقطة على الشاشة (لمتابعة الإصبع) */
  function laneAtX(cx) {
    var r = stage.getBoundingClientRect();
    var k = r.width / W;
    var x = (cx - r.left) / k;
    var half = SCALE_M * 0.55;
    if (x > CX + half) return 0;
    if (x < CX - half) return 2;
    return 1;
  }

  /* لمس/ماوس واحد بيفرّق بين الدوسة والسحبة:
     أقل من ١٠px دوسة · أكتر سحبة · والسحبة بتتبع الإصبع حارة بحارة */
  var pX = null, pY = null, pId = null, pFollow = false;

  stage.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return;
    var t = e.target;
    if (t && t.closest && t.closest('button')) return;
    if (S.screen !== 'play' || S.paused || S.resolving) return;
    pX = e.clientX; pY = e.clientY; pId = e.pointerId; pFollow = false;
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
  });

  stage.addEventListener('pointermove', function (e) {
    if (pX === null || e.pointerId !== pId) return;
    var dx = e.clientX - pX, dy = e.clientY - pY;
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    if (Math.abs(dx) <= Math.abs(dy)) return;
    var l = laneAtX(e.clientX);
    if (l !== S.lane) {
      S.tilt = l < S.lane ? -1 : 1;
      S.lane = l;
      setTimeout(function () { S.tilt = 0; }, 220);
      pFollow = true;
    }
  });

  stage.addEventListener('pointerup', function (e) {
    if (pX === null || e.pointerId !== pId) return;
    var dx = e.clientX - pX, dy = e.clientY - pY;
    var moved = Math.abs(dx) >= 10 || Math.abs(dy) >= 10;
    if (!moved) {
      tapAt(e.clientX, e.clientY);
    } else if (!pFollow && Math.abs(dx) >= 20 && Math.abs(dx) > Math.abs(dy)) {
      moveLane(dx < 0 ? 1 : -1);
    }
    pX = null; pY = null; pId = null;
  });

  stage.addEventListener('pointercancel', function () { pX = null; pY = null; pId = null; });

  $('tapL').addEventListener('click', function () { moveLane(1); });
  $('tapR').addEventListener('click', function () { moveLane(-1); });

  function togglePause() {
    if (S.screen !== 'play') return;
    S.paused = !S.paused;
    $('pause').classList.toggle('hide', !S.paused);
  }
  $('stopBtn').addEventListener('click', togglePause);
  $('pauseYes').addEventListener('click', togglePause);
  $('pauseOut').addEventListener('click', backToStart);

  $('exBtn').addEventListener('click', function () {
    $('explain').classList.add('hide');
    if (S.hearts <= 0) { endRun(); return; }
    nextQuestion();
  });

  $('goBtn').addEventListener('click', startRun);
  $('againBtn').addEventListener('click', startRun);
  $('changeBtn').addEventListener('click', backToStart);

  function backToStart() {
    S.screen = 'start';
    S.paused = false;
    S.travel = 0;
    startEl.classList.remove('hide');
    hud.classList.add('hide');
    panel.classList.add('hide');
    gatesBox.classList.add('hide');
    $('tapR').classList.add('hide');
    $('tapL').classList.add('hide');
    $('end').classList.add('hide');
    $('pause').classList.add('hide');
    $('explain').classList.add('hide');
  }

  /* ---------- اختيار الدرس ---------- */
  var pickSubject = 'اللغة العربية';
  $('challengeBar').addEventListener('click', openPicker);
  $('pickClose').addEventListener('click', function () { $('picker').classList.add('hide'); });

  function openPicker() {
    $('picker').classList.remove('hide');
    renderPicker();
  }

  function renderPicker() {
    var subs = [];
    LESSONS.forEach(function (l) { if (subs.indexOf(l.s) < 0) subs.push(l.s); });
    var tabs = subs.map(function (s) {
      return '<button class="tab' + (s === pickSubject ? ' on' : '') + '" data-s="' + esc(s) + '">' + esc(s) + '</button>';
    }).join('');
    $('pickTabs').innerHTML = tabs;
    var cur = null, rows = '';
    LESSONS.filter(function (l) { return l.s === pickSubject; }).forEach(function (l) {
      if (l.b !== cur) { cur = l.b; rows += '<div class="pbook">' + esc(l.b) + '</div>'; }
      rows += '<button class="prow' + (l.id === S.lessonId ? ' on' : '') + '" data-id="' + l.id + '">' +
        '<span class="pt">' + esc(l.t) + '</span><span class="pn">' + arNum(l.n) + ' سؤال</span></button>';
    });
    $('pickList').innerHTML = rows;
    Array.prototype.forEach.call($('pickTabs').children, function (b) {
      b.onclick = function () { pickSubject = b.getAttribute('data-s'); renderPicker(); };
    });
    Array.prototype.forEach.call($('pickList').querySelectorAll('.prow'), function (b) {
      b.onclick = function () {
        setLesson(byId[+b.getAttribute('data-id')]);
        $('picker').classList.add('hide');
        renderPicker();
      };
    });
  }

  /* ---------- إقلاع ---------- */
  setLesson(pickDefaultLesson());
  $('bankLine').textContent = arNum(BANK.total) + ' سؤال · ' + arNum(LESSONS.length) + ' درس';

  /* واجهة للاختبار (مش جزء من اللعب) */
  window.__run = {
    start: function (lessonId) { if (lessonId) setLesson(byId[lessonId]); startRun(); },
    move: moveLane,
    lane: function (n) { S.lane = n; S.px = laneXOf(n); },
    correct: function () { var q = S.queue[S.qi]; for (var i = 0; i < 3; i++) if (q.opts[i].ok) return i; return -1; },
    progress: function (p) { S.tq = p * S.qtMs; S.gateZ = Z_FAR - (Z_FAR - Z_M) * p; placeGates(); updateBar(p); },
    resolveNow: resolve,
    freeze: function () { S.frozen = true; },
    unfreeze: function () { S.frozen = false; },
    openPicker: openPicker,
    state: function () {
      return {
        screen: S.screen, lessonId: S.lessonId, score: S.score, hearts: S.hearts,
        ok: S.ok, no: S.no, streak: S.streak, qi: S.qi, lane: S.lane,
        gateZ: +S.gateZ.toFixed(2), qtMs: S.qtMs, px: +S.px.toFixed(3), short: !!(S.queue[S.qi] && S.queue[S.qi].short),
        queueLen: S.queue.length, total: BANK.total, lessons: LESSONS.length
      };
    }
  };
})();
