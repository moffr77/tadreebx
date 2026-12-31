/* ============================================================
   السبورة — طباشير على سبورة حقيقية، الكتابة بتتكتب مع الصوت
   كل حاجة من بيانات الدرس نفسه: مفيش نص أو رسم وهمي
   ============================================================ */
var BB = {
  l: null, steps: [], i: 0, pages: [], page: 0, flat: [], shown: 0,
  playing: false, started: false, speed: 1, mode: '', durMs: 0, t0: 0,
  audio: null, actx: null, analyser: null, srcNode: null, freq: null,
  raf: 0, mountAt: 0, dead: false, lastLine: -1
};

function bbEl(id) { return document.getElementById(id); }

/* ---------------- ألوان الطباشير ---------------- */
function bbColor(c) {
  return c === 'warm' ? '#ffe08a' : c === 'sky' ? '#a8d8ff' : c === 'green' ? '#b6f0c6'
    : c === 'pink' ? '#ffc0d4' : '#f2f6ef';
}

/* ---------------- رسم عناصر الخطوة ---------------- */
/* المعادلات: نص لاتيني/أرقام بس بيتعرض LTR معزول، والنص المخلوط بيتعزل مقطع مقطع */
function bbBidi(t) {
  var s = String(t || '');
  if (!/[\u0600-\u06FF]/.test(s)) return { ltr: true, html: h(s) };
  var out = '', re = /[A-Za-z0-9\u00B2\u00B3\u00B9\u2070-\u207F\u2080-\u209C\u00B7\u00B0\u00B1\u00D7\u2192\u2190\u21CC\u2261^+*\/=().,%\-]+/g, last = 0, m;
  while ((m = re.exec(s))) {
    out += h(s.slice(last, m.index));
    out += '<bdi dir="ltr">' + h(m[0]) + '</bdi>';
    last = m.index + m[0].length;
  }
  out += h(s.slice(last));
  return { ltr: false, html: out };
}
function bbFigure(st) {
  var els = (st && st.draw) || [];
  var W = 300, H = 110, body = '', labels = [];
  els.forEach(function (d) {
    var col = bbColor(d.color), t = '';
    var x = (d.x || 0) * W, y = (d.y || 0) * H;
    if (d.op === 'rect') {
      t = '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (d.w * W).toFixed(1) +
          '" height="' + (d.h * H).toFixed(1) + '" rx="3" fill="none" stroke="' + col + '" stroke-width="1.7"/>';
    } else if (d.op === 'circle') {
      t = '<circle cx="' + ((d.cx || 0) * W).toFixed(1) + '" cy="' + ((d.cy || 0) * H).toFixed(1) +
          '" r="' + ((d.r || 0.03) * H).toFixed(1) + '" fill="none" stroke="' + col + '" stroke-width="1.7"/>';
    } else if (d.op === 'line') {
      t = '<line x1="' + (d.x1 * W).toFixed(1) + '" y1="' + (d.y1 * H).toFixed(1) + '" x2="' +
          (d.x2 * W).toFixed(1) + '" y2="' + (d.y2 * H).toFixed(1) + '" stroke="' + col +
          '" stroke-width="1.7" stroke-linecap="round"/>';
    } else if (d.op === 'arrow') {
      var ax1 = d.x1 * W, ay1 = d.y1 * H, ax2 = d.x2 * W, ay2 = d.y2 * H;
      var ang = Math.atan2(ay2 - ay1, ax2 - ax1), hl = 7;
      t = '<line x1="' + ax1.toFixed(1) + '" y1="' + ay1.toFixed(1) + '" x2="' + ax2.toFixed(1) + '" y2="' + ay2.toFixed(1) +
          '" stroke="' + col + '" stroke-width="1.7" stroke-linecap="round"/>' +
          '<polyline points="' + (ax2 - hl * Math.cos(ang - 0.5)).toFixed(1) + ',' + (ay2 - hl * Math.sin(ang - 0.5)).toFixed(1) + ' ' +
          ax2.toFixed(1) + ',' + ay2.toFixed(1) + ' ' + (ax2 - hl * Math.cos(ang + 0.5)).toFixed(1) + ',' + (ay2 - hl * Math.sin(ang + 0.5)).toFixed(1) +
          '" fill="none" stroke="' + col + '" stroke-width="1.7" stroke-linecap="round"/>';
    } else if (d.op === 'wave') {
      var pts = [], steps = 16, wpx = d.w * W, hpx = d.h * H;
      for (var k = 0; k <= steps; k++) {
        pts.push((x + (wpx * k / steps)).toFixed(1) + ',' + (y + hpx / 2 - Math.sin(k / steps * Math.PI * 2) * hpx / 2).toFixed(1));
      }
      t = '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + col + '" stroke-width="1.7" stroke-linecap="round"/>';
    } else if (d.op === 'path') {
      var pp = (d.points || []).map(function (p) { return (p[0] * W).toFixed(1) + ',' + (p[1] * H).toFixed(1); }).join(' ');
      t = '<polyline points="' + pp + '" fill="none" stroke="' + col + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>';
    } else if (d.op === 'text') {
      /* النص بيترسم HTML مش SVG text: SVG text بيرسم الحروف معكوسة جوه الـWebView */
      labels.push({ x: d.x || 0, y: d.y || 0, txt: d.label || '', col: col, big: true });
    }
    body += t;
    if (d.label && d.op !== 'text') {
      var la = d.labelAt, mid = false, gap = null;
      /* لافتة المستطيل: labelAt جوه الصندوق → تتوسّط. بره الصندوق → يتحترم مع فراغ ٦px عن حد الصندوق */
      if (la && d.op === 'rect' && la[1] >= (d.y || 0) - 1e-9 && la[1] <= (d.y || 0) + (d.h || 0) + 1e-9) la = null;
      if (!la && d.op === 'rect') { la = [(d.x || 0) + (d.w || 0) / 2, (d.y || 0) + (d.h || 0) / 2]; mid = true; }
      if (!la) la = [(d.x || d.cx || 0.5), (d.y || d.cy || 0.1) - 0.06];
      if (d.op === 'rect' && !mid) {
        var bt = (d.y || 0) * H, bb2 = ((d.y || 0) + (d.h || 0)) * H, ap = la[1] * H;
        if (ap <= bt) { var dlt = bt - 6 - ap; gap = dlt < 0 ? 'calc(-100% - ' + (-dlt).toFixed(1) + 'px)' : 'calc(-100% + ' + dlt.toFixed(1) + 'px)'; }
        else if (ap >= bb2) gap = (bb2 + 6 - ap).toFixed(1) + 'px';
      }
      labels.push({ x: la[0], y: la[1], txt: d.label, col: col, big: false, mid: mid, gap: gap });
    }
  });
  var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
    '<defs><filter id="bbRough" filterUnits="userSpaceOnUse" x="' + (-W * 0.2) + '" y="' + (-H * 0.2) + '" width="' + (W * 1.4) + '" height="' + (H * 1.4) + '">' +
    '<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="9" result="n"/>' +
    '<feDisplacementMap in="SourceGraphic" in2="n" scale="1.5" xChannelSelector="R" yChannelSelector="G"/>' +
    '</filter></defs><g filter="url(#bbRough)">' + body + '</g></svg>';
  var lab = labels.map(function (L) {
    var ty = L.mid ? '-50%' : (L.gap || ((L.y < 0.12) ? '2px' : 'calc(-100% - 2px)'));
    var B = bbBidi(L.txt);
    return '<span class="bbl' + (L.big ? ' big' : '') + (B.ltr ? ' ltr' : '') + '" dir="' + (B.ltr ? 'ltr' : 'rtl') +
      '" style="right:' + ((1 - L.x) * 100).toFixed(2) + '%;top:' + (L.y * 100).toFixed(2) + '%;color:' + L.col +
      (B.ltr ? ';direction:ltr;unicode-bidi:isolate' : '') +
      ';transform:translate(50%,' + ty + ')">' + B.html + '</span>';
  }).join('');
  return '<div class="bb-shapes">' + svg + '</div>' + lab;
}

/* ---------------- هيكل الشاشة ---------------- */
function boardHtml(l) {
  var steps = (l.board && l.board.steps) || [];
  if (!steps.length) return '<div class="board-fail">الدرس ده ملهوش رسم على السبورة.</div>';
  var speeds = [0.75, 1, 1.25, 1.5].map(function (v) {
    var lbl = v === 0.75 ? '٠٫٧٥' : v === 1 ? '١' : v === 1.25 ? '١٫٢٥' : '١٫٥';
    return '<button type="button" role="option" data-speed="' + v + '" class="' + (v === 1 ? 'on' : '') + '"' +
      ' aria-selected="' + (v === 1 ? 'true' : 'false') + '">' +
      '<span dir="ltr" style="unicode-bidi:isolate">' + lbl + '×</span></button>';
  }).join('');
  return '<div class="bbwrap">' +
    '<div class="bb-frame">' +
      '<div class="bb-surface" id="bbSurface">' +
        '<div class="bb-top"><span class="bb-title" id="bbTitle" data-full="' + h(l.title || '') + '">' + h(l.title || '') + '</span>' +
          '<span class="bb-count" id="bbCount">خطوة ١ من ' + arNum(steps.length) + '</span>' +
          '<span class="bb-state" id="bbState">' + (AUDIO_READY ? 'بيتشرح بالصوت' : 'الشرح مكتوب') + '</span></div>' +
        '<div class="bb-fig" id="bbFig"></div>' +
        '<div class="bb-text" id="bbText"></div>' +
        '<canvas class="bb-wave" id="bbWave" height="24"></canvas>' +
        '<div class="bb-page" id="bbPage"></div>' +
        '<div class="bb-chalk" id="bbChalk"></div>' +
        '<button type="button" class="bb-play" id="bbPlay"><span class="disc">' + icon('play') + '</span>' +
          '<span id="bbPlayTxt">شغّل الشرح</span></button>' +
      '</div>' +
      '<div class="bb-tray" aria-hidden="true"><i></i><i></i><i class="c3"></i></div>' +
    '</div>' +
    '<div class="bb-nav">' +
      '<button type="button" class="bb-jump" id="bbPrev" aria-label="تأخير">' + icon('play') + '<span>تأخير</span></button>' +
      '<div class="bb-prog"><input type="range" id="bbRange" min="1" max="' + steps.length + '" value="1" step="1" aria-label="انتقال لأي خطوة"></div>' +
      '<button type="button" class="bb-jump" id="bbNext" aria-label="تقديم"><span>تقديم</span>' + icon('play') + '</button>' +
    '</div>' +
    '<div class="bb-bar">' +
      '<button type="button" class="bb-btn2" id="bbReplay">' + icon('refresh') + '<span>إعادة</span></button>' +
      '<button type="button" class="bb-btn2" id="bbTheme">' + icon('book') + '<span id="bbThemeTxt">السبورة</span></button>' +
      '<button type="button" class="bb-btn2" id="bbSpeedBtn" aria-haspopup="listbox" aria-expanded="false">' +
        icon('clock') + '<span id="bbSpeedTxt">سرعة ١×</span></button>' +
      '<div class="bb-speedmenu" id="bbSpeedMenu" role="listbox" hidden>' + speeds + '</div>' +
    '</div>' +
  '</div>';
}

/* ---------------- تقسيم النص على ألواح وسطور ---------------- */
function bbPaginate(text, host) {
  var probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;left:0;right:0;top:0;bottom:auto;height:auto;overflow:visible;' +
    'font:inherit;line-height:inherit;text-align:inherit;direction:inherit;';
  host.appendChild(probe);
  var maxH = host.clientHeight || 200;
  function measure(list) {
    probe.innerHTML = '';
    list.forEach(function (ln) {
      var d = document.createElement('div');
      d.className = 'ln';
      d.textContent = ln;
      probe.appendChild(d);
    });
    return probe.scrollHeight;
  }
  function fitsOne(t) {
    probe.innerHTML = '';
    var d = document.createElement('div');
    d.className = 'ln';
    d.textContent = t;
    probe.appendChild(d);
    return probe.scrollHeight <= 28;
  }
  /* ١) نقسّم النص جمل (نقطة/استفهام/تعجب/فاصلة منقوطة/نقطتين) — القطع بيحصل بين الجمل */
  var sents = String(text || '').match(/[^.!?\u061F\u06D4\u061B:\n]+[.!?\u061F\u06D4\u061B:]*/g) || [];
  /* ٢) كل جملة تتلفّ سطور */
  var groups = [];
  sents.forEach(function (sn) {
    var ws = sn.trim().split(/\s+/).filter(Boolean);
    if (!ws.length) return;
    var lines = [], buf = '';
    ws.forEach(function (w) {
      var t = buf ? buf + ' ' + w : w;
      if (!fitsOne(t) && buf) { lines.push(buf); buf = w; }
      else buf = t;
    });
    if (buf) lines.push(buf);
    groups.push(lines);
  });
  /* مقدمة منتهية بنقطتين لازم تفضل مع القايمة اللي بعدها — مش نقطة قطع */
  var merged = [];
  for (var gi = 0; gi < groups.length; gi++) {
    var g = groups[gi];
    while (gi < groups.length - 1 && /[:\u061B]$/.test(String(g[g.length - 1] || '').trim())) {
      gi++;
      g = g.concat(groups[gi]);
    }
    merged.push(g);
  }
  groups = merged;
  /* ٣) نلمّ الجمل في ألواح: اللوح بيقفل عند نهاية جملة، والجملة الطويلة لوحدها تتقسّم سطور */
  var pages = [], cur = [];
  groups.forEach(function (g) {
    var test = cur.concat(g);
    if (cur.length && measure(test) > maxH) {
      pages.push(cur);
      cur = g.slice();
    } else cur = test;
    /* جملة أطول من اللوح لوحدها: نقسمها بالقياس */
    while (cur.length && measure(cur) > maxH) {
      var n = cur.length, keep = 0;
      for (var k = 1; k <= n; k++) {
        if (measure(cur.slice(0, k)) > maxH) break;
        keep = k;
      }
      if (!keep) keep = 1;
      pages.push(cur.slice(0, keep));
      cur = cur.slice(keep);
    }
  });
  if (cur.length) pages.push(cur);
  /* كلمة يتيمة في آخر اللوح: ننزّل كلمة من السطر اللي قبله — جوه نفس اللوح بس.
     ولو التنزيل هيكبّر اللوح عن مساحته، نسيبها زي ما هي: الحدود أهم من الشكل. */
  pages.forEach(function (pg) {
    if (pg.length < 2) return;
    var lastW = String(pg[pg.length - 1] || '').trim().split(/\s+/).filter(Boolean);
    if (lastW.length !== 1) return;
    var prevW = String(pg[pg.length - 2] || '').trim().split(/\s+/).filter(Boolean);
    if (prevW.length < 2) return;
    var moved = prevW.pop();
    var cand = pg.slice(0, pg.length - 2).concat([prevW.join(' '), moved + ' ' + lastW[0]]);
    if (measure(cand) <= maxH) {
      pg[pg.length - 2] = prevW.join(' ');
      pg[pg.length - 1] = moved + ' ' + lastW[0];
    }
  });
  probe.parentNode.removeChild(probe);
  return pages.length ? pages : [['']];
}

/* ---------------- عرض خطوة ---------------- */
/* التسميات HTML: أي واحدة طالعة فوق الشريط العلوي تتنزّل تحت نقطة الارتكاز */
/* وسم الصوت الطويل (٩٧-audio-remote بيكتبه) بياخد ٤٢٪ من الشريط فيقصّ العنوان.
   العنوان أهم — فالوسم بيتقصّر لـ«بدون صوت» وبس، والمعنى واضح من السبورة نفسها. */
function bbShortState() {
  var el = bbEl('bbState');
  if (!el || el.__bbShort) return;
  el.__bbShort = 1;
  /* وقت السبورة جانب الحالة — من نفس دالة الساعة، مش رقم مكتوب.
     الوسم بيبقى: «بدون صوت · سبورة ~١٠ د» */
  function boardMin() {
    var ms = (window.TX_LESSON_BOARD_MS && BB.l) ? window.TX_LESSON_BOARD_MS(BB.l.id) : 0;
    return ms ? Math.max(1, Math.round(ms / 60000)) : 0;
  }
  function fix() {
    var t = String(el.textContent || '');
    var cut = t.indexOf(' · سبورة');
    if (cut > 0) t = t.slice(0, cut);
    if (t.length > 10 && t.indexOf('بدون صوت') === 0) t = 'بدون صوت';
    var m = boardMin();
    var want = m ? (t + ' · سبورة ~' + arNum(m) + ' د') : t;
    if (el.textContent !== want) el.textContent = want;
  }
  fix();
  if (window.MutationObserver) new MutationObserver(fix).observe(el, { childList: true, characterData: true, subtree: true });
}

/* ارتفاع السبورة = اللي فاضل من الشاشة فعلًا: بنقيس مكان السطح وبنطرح الشريط
   اللي تحته وشريط التنقل. مفيش رقم سحري، فأي تصغير في الكروم بيدخل جوه السبورة لوحده. */
/* عنوان الدرس: كامل دايمًا — مفيش قص ومفيش «...».
   بنحاول ٣ سطور بالمقاس العادي، ولو مش داخل بنصغّر الخط لحد ما يدخل (بحد أدنى ٩٫٥px).
   الاسم الكامل موجود في data-full، فمفيش معلومة بتضيع. */
function bbFitTitle() {
  var el = bbEl('bbTitle');
  if (!el) return;
  var full = el.getAttribute('data-full') || el.textContent || '';
  el.style.webkitLineClamp = 'unset';
  el.style.fontSize = '';
  el.textContent = full;
  var size = parseFloat(getComputedStyle(el).fontSize) || 13.5;
  var guard = 0, lh = 0, max = 0;
  function fits() {
    lh = parseFloat(getComputedStyle(el).lineHeight) || size * 1.32;
    max = lh * 3 + 2;
    return el.scrollHeight <= max;
  }
  while (!fits() && size > 9.5 && guard++ < 20) {
    size -= 0.5;
    el.style.fontSize = size + 'px';
  }
  el.style.webkitLineClamp = '';
}

function bbFit() {
  var surf = bbEl('bbSurface'), wrap = document.querySelector('.bbwrap');
  if (!surf || !wrap) return;
  var nav = document.querySelector('.nav');
  var navH = nav ? nav.getBoundingClientRect().height : 74;
  var sr = surf.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
  var over = Math.max(0, wr.height - sr.height);       /* الإطار + شريط السرعة جوه الـwrap */
  var limit = (window.innerHeight || 800) - navH - 8;   /* آخر نقطة قبل شريط التنقل */
  var avail = limit - wr.top - over;
  /* السقف مش ثابت: السبورة تقدر تكبر بمقدار الزيادة في ارتفاع الشاشة فوق التصميم المرجعي
     (٨٤٤) لحد ٤٨٠ — يعني شاشة أطول = سبورة أطول، والمرجعي ما يتغيّرش. */
  var REF = 844, maxH = Math.min(480, 392 + Math.max(0, (window.innerHeight || REF) - REF));
  var h = Math.max(170, Math.min(maxH, Math.round(avail)));
  if (Math.abs(h - sr.height) > 1) surf.style.height = h + 'px';
  /* تصحيح أخير: لو الصفحة لسه بتسكرول (مسافات/عناصر تحت السبورة) ناخد الفرق من السبورة */
  for (var k = 0; k < 3; k++) {
    var doc = document.documentElement;
    var extra = doc.scrollHeight - (window.innerHeight || 800);
    if (extra <= 1) break;
    h = Math.max(170, h - extra);
    surf.style.height = h + 'px';
  }
}

function bbClampLabels(fig) {
  var hd = document.querySelector('.bb-top');
  if (!hd) return;
  var lim = hd.getBoundingClientRect().bottom + 2;
  var lb = fig.querySelectorAll('.bbl');
  for (var i = 0; i < lb.length; i++) {
    if (lb[i].getBoundingClientRect().top < lim) lb[i].style.transform = 'translate(50%,0)';
  }
}

function bbRenderStep(i) {
  var st = BB.steps[i] || BB.steps[0];
  if (!st) return;
  BB.i = i;
  var rng = bbEl('bbRange'); if (rng) rng.value = String(i + 1);
  var fig = bbEl('bbFig'), txt = bbEl('bbText'), cnt = bbEl('bbCount');
  if (!fig || !txt) { BB.dead = true; return; }
  bbFit();
  bbFitTitle();
  fig.innerHTML = bbFigure(st);
  bbClampLabels(fig);
  bbShortState();
  var hasShape = (st.draw || []).some(function (d) { return d.op !== 'text'; });
  var hasLabel = (st.draw || []).some(function (d) { return d.op === 'text' && d.label; });
  var only  = !hasShape;                  /* خطوة نصية (مفيش شكل) */
  var empty = !hasShape && !hasLabel;     /* خطوة فاضية تمامًا */
  fig.style.display = (st.draw && st.draw.length) ? '' : 'none';
  fig.style.height = only ? '58px' : '';
  var surfEl = bbEl('bbSurface');
  if (surfEl) {
    surfEl.classList.toggle('no-fig', !!empty);
    surfEl.classList.toggle('label-only', !!only && !empty);
  }
  txt.style.top = '';
  if (cnt) cnt.textContent = 'خطوة ' + arNum(i + 1) + ' من ' + arNum(BB.steps.length);
  BB.pages = bbPaginate(st.say || '', txt);
  BB.page = 0; BB.shown = 0; BB.lastLine = -1;
  var dur = window.TX_DUR && window.TX_DUR[BB.l.id] && window.TX_DUR[BB.l.id][st.n];
  var words = String(st.say || '').split(/\s+/).filter(Boolean).length;
  BB.durMsRaw = dur ? Math.max(2600, dur + 600) : Math.max(2600, words * 380 + 900);
  BB.durMs = BB.durMsRaw;
  bbPlanPacing();
  bbShowPage(true);
}

window.TX_BB = BB;
window.TX_BB_STEP = bbRenderStep;
window.bbFigure = bbFigure; /* للتشخيص: رسم خطوة مؤقتة وقياسها من الـconsole */

function bbShowPage(first) {
  var txt = bbEl('bbText');
  if (!txt) return;
  txt.style.display = 'flex';
  txt.style.flexDirection = 'column';
  txt.style.justifyContent = 'center';
  var lines = BB.pages[BB.page] || [];
  txt.innerHTML = lines.map(function (ln, k) {
    return '<div class="ln" data-k="' + k + '">' + bx(ln) + '</div>';
  }).join('');
  txt.style.animation = first ? 'none' : 'bbPage .34s ease both';
  var pg = bbEl('bbPage');
  if (pg) pg.textContent = BB.pages.length > 1 ? ('لوح ' + arNum(BB.page + 1) + ' من ' + arNum(BB.pages.length)) : '';
  /* السبورة ما تبقاش فاضية: أول سطر يظهر فورًا مع بداية اللوح */
  var l0 = txt.querySelector('.ln');
  if (l0 && !l0.classList.contains('on')) { l0.classList.add('on'); if (BB.shown < 1) BB.shown = 1; }
}

function bbReveal(n) {
  var txt = bbEl('bbText');
  if (!txt) return;
  var lines = txt.querySelectorAll('.ln');
  for (var k = 0; k < lines.length; k++) {
    if (k <= n && !lines[k].classList.contains('on')) {
      lines[k].classList.add('on');
      if (k === n) bbMoveChalk(lines[k]);
    }
  }
}

function bbMoveChalk(lineEl) {
  var ch = bbEl('bbChalk'), sf = bbEl('bbSurface');
  if (!ch || !sf) return;
  var a = lineEl.getBoundingClientRect(), b = sf.getBoundingClientRect();
  var right = b.right - a.left + 4;
  ch.style.right = Math.max(6, right) + 'px';
  ch.style.top = (a.bottom - b.top + 7) + 'px';
  ch.style.opacity = '1';
}

/* ---------------- الصوت ---------------- */
function bbAudio() {
  if (BB.audio) return BB.audio;
  var a = new Audio();
  a.preload = 'auto';
  a.addEventListener('ended', function () { if (BB.playing) bbNextStep(); });
  a.addEventListener('error', function () { BB.analyser = null; bbState('بدون صوت'); });
  BB.audio = a;
  return a;
}

function bbAnalyser() {
  if (BB.analyser) return BB.analyser;
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    BB.actx = BB.actx || new AC();
    BB.srcNode = BB.actx.createMediaElementSource(bbAudio());
    BB.analyser = BB.actx.createAnalyser();
    BB.analyser.fftSize = 128;
    BB.freq = new Uint8Array(BB.analyser.frequencyBinCount);
    BB.srcNode.connect(BB.analyser);
    BB.analyser.connect(BB.actx.destination);
  } catch (e) { BB.analyser = null; }
  return BB.analyser;
}

function bbPlayStep(i) {
  bbRenderStep(i);
  var st = BB.steps[i];
  var a = bbAudio();
  var src = state.sound ? ('./audio/' + BB.l.id + '/' + st.n + '.mp3') : '';
  if (!src) { bbState('بدون صوت'); BB.t0 = Date.now(); return; }
  try { a.src = src; a.playbackRate = BB.speed; a.currentTime = 0; } catch (e) {}
  bbAnalyser();
  if (BB.actx && BB.actx.state === 'suspended') { try { BB.actx.resume(); } catch (e) {} }
  var pr = a.play();
  if (pr && pr.catch) pr.catch(function () { bbState('بدون صوت'); });
  BB.t0 = Date.now();
}

function bbState(msg) { var el = bbEl('bbState'); if (el) el.textContent = msg; }

function bbNextStep() {
  var now = Date.now();
  if (now - (BB.stepAt || 0) < 250) return;   /* الصوت والحلقة مايقدّموش الخطوة مرتين */
  BB.stepAt = now;
  if (BB.i + 1 < BB.steps.length) { bbPlayStep(BB.i + 1); }
  else { BB.playing = false; bbState('خلص الدرس'); var p = bbEl('bbPlay'); if (p) { p.hidden = false; bbEl('bbPlayTxt').textContent = 'أعد من الأول'; } }
}

/* ---------------- توقيت العرض: كل سطر بياخد وقته من كلامه ----------------
   مش مؤقت ثابت لكل السطور: السطر الطويل يقعد أطول من القصير، ومجموع الخطوة = durMs.
   الحد الأدنى للسطر: ٢٥٠ مللي × كلمة + ٦٠٠ (وعلى شاشة ٣٦٠ يزيد: ٢٨٠ و٧٠٠) — الطالب
   على الشاشة الصغيرة بيقرا أبطأ والسطور أقصر، فعدد السطور بيزيد والحد الأدنى بيزيد معاه. */
function bbPlanPacing() {
  var narrow = (window.innerWidth || 390) <= 360;
  var perWord = narrow ? 280 : 250;
  var perLine = narrow ? 700 : 600;
  var floors = [], sum = 0;
  (BB.pages || []).forEach(function (pg) {
    floors.push((pg || []).map(function (ln) {
      var w = String(ln || '').split(/\s+/).filter(Boolean).length;
      var ms = perWord * w + perLine;
      sum += ms;
      return ms;
    }));
  });
  var total = Math.max(BB.durMsRaw || 0, sum);
  var k = sum ? total / sum : 1;
  BB.flat = [];
  var t = 0;
  floors.forEach(function (arr, pi) {
    arr.forEach(function (ms, li) {
      var d = ms * k;
      BB.flat.push({ p: pi, l: li, s: t, d: d });
      t += d;
    });
  });
  BB.durMs = t;
  BB.pace = { perWord: perWord, perLine: perLine, floorSum: sum, raw: BB.durMsRaw || 0, planned: t };
}

/* الوقت الحالي جوه الخطوة بالمللي. الصوت لو شغال هو المرجع، ومن غير صوت الساعة.
   السرعة (٠٫٧٥/١/١٫٢٥/١٫٥) بتقسم الوقت بشكل خطي: «١» = المدة الحقيقية. */
function bbStepClock() {
  var a = BB.audio;
  if (a && a.duration && !isNaN(a.duration) && !a.paused && !a.ended && !a.error) {
    return Math.min(1, a.currentTime / a.duration) * (BB.durMs || 0);
  }
  return Math.max(0, (Date.now() - BB.t0) * (BB.speed || 1));
}

function bbProgress() {
  if (!BB.started) return 0;
  return Math.min(1, bbStepClock() / (BB.durMs || 1));
}

function bbLoop() {
  if (BB.dead || !bbEl('bbSurface')) { BB.dead = true; return; }
  BB.raf = requestAnimationFrame(bbLoop);
  if (!BB.playing) { bbDrawWave(); return; }
  var t = bbStepClock();
  var flat = BB.flat || [];
  if (!flat.length) { bbDrawWave(); return; }
  var cell = flat[flat.length - 1];
  for (var q = 0; q < flat.length; q++) { if (t < flat[q].s + flat[q].d) { cell = flat[q]; break; } }
  if (cell.p !== BB.page) { BB.page = cell.p; BB.lastLine = -1; bbShowPage(false); }
  if (cell.l !== BB.lastLine) {
    BB.lastLine = cell.l;
    bbReveal(Math.min(cell.l, (BB.pages[cell.p] || []).length - 1));
  }
  if (t >= (BB.durMs || 0) - 1) bbNextStep();
  bbDrawWave();
}

function bbDrawWave() {
  var c = bbEl('bbWave');
  if (!c) return;
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  var w = c.clientWidth || 300, h = 24;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  }
  var g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  var live = BB.analyser && BB.playing && BB.audio && !BB.audio.paused;
  if (!live) {
    g.strokeStyle = 'rgba(242,246,239,.22)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    return;
  }
  BB.analyser.getByteFrequencyData(BB.freq);
  var n = 34, bw = w / n, mid = h / 2;
  g.strokeStyle = 'rgba(242,246,239,.85)';
  g.lineCap = 'round';
  for (var i = 0; i < n; i++) {
    var v = BB.freq[Math.floor(i * BB.freq.length / n)] / 255;
    var amp = Math.max(0.06, v) * (h / 2 - 1);
    g.lineWidth = Math.max(1.2, bw * 0.34);
    g.beginPath();
    g.moveTo(i * bw + bw / 2, mid - amp);
    g.lineTo(i * bw + bw / 2, mid + amp);
    g.stroke();
  }
}

/* ---------------- التحكم ---------------- */
function bbMount(l, mode) {
  BB.l = l; BB.steps = (l.board && l.board.steps) || []; BB.mode = mode || '';
  BB.i = 0; BB.playing = false; BB.started = false; BB.dead = false; BB.speed = 1;
  BB.page = 0; BB.shown = 0; BB.lastLine = -1; BB.mountAt = Date.now();
  if (!BB.steps.length) return;
  bbRenderStep(0);
  var play = bbEl('bbPlay');
  if (play) play.onclick = function () {
    play.hidden = true;
    BB.started = true; BB.playing = true;
    bbPlayStep(BB.i);
    bbState(AUDIO_READY ? 'بيتشرح بالصوت' : 'الشرح مكتوب على السبورة');
  };
  /* تقديم/تأخير + شريط تقدم: الطالب اللي فاته جزء يرجع له من غير ما يعيد من الأول */
  function bbJump(d) {
    var t = BB.i + d;
    if (t < 0) t = 0;
    if (t > BB.steps.length - 1) t = BB.steps.length - 1;
    BB.started = true;
    var p = bbEl('bbPlay'); if (p) p.hidden = true;
    bbPlayStep(t);
  }
  var pv = bbEl('bbPrev'), nx = bbEl('bbNext'), rg = bbEl('bbRange');
  if (pv) pv.onclick = function () { bbJump(-1); };
  if (nx) nx.onclick = function () { bbJump(1); };
  if (rg) {
    rg.oninput = function () {
      var v = parseInt(rg.value, 10) - 1;
      if (isNaN(v)) return;
      BB.started = true;
      var p = bbEl('bbPlay'); if (p) p.hidden = true;
      bbPlayStep(v);
    };
  }
  var rep = bbEl('bbReplay');
  if (rep) rep.onclick = function () {
    BB.playing = true; BB.started = true; BB.page = 0;
    var p = bbEl('bbPlay'); if (p) p.hidden = true;
    bbPlayStep(0);
  };
  var th = bbEl('bbTheme'), tt = bbEl('bbThemeTxt');
  function paintTheme() {
    var sf = bbEl('bbSurface');
    if (sf) sf.classList.toggle('light', !!state.boardLight);
    if (th) th.classList.toggle('on', !!state.boardLight);
    if (tt) tt.textContent = 'السبورة';
  }
  paintTheme();
  if (th) th.onclick = function () { state.boardLight = !state.boardLight; save(); paintTheme(); };
  var spBtn = bbEl('bbSpeedBtn'), spMenu = bbEl('bbSpeedMenu'), spTxt = bbEl('bbSpeedTxt');
  function paintSpeed() {
    var v = BB.speed || 1;
    var lbl = v === 0.75 ? '٠٫٧٥' : v === 1 ? '١' : v === 1.25 ? '١٫٢٥' : '١٫٥';
    if (spTxt) spTxt.textContent = 'سرعة ' + lbl + '×';
  }
  if (spBtn && spMenu) {
    spBtn.onclick = function (e) {
      e.stopPropagation();
      var open = spMenu.hidden;
      spMenu.hidden = !open;
      spBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    document.addEventListener('click', function (e) {
      if (!spMenu.hidden && !spMenu.contains(e.target) && e.target !== spBtn && !spBtn.contains(e.target)) {
        spMenu.hidden = true; spBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }
  paintSpeed();
  Array.prototype.forEach.call(document.querySelectorAll('#bbSpeedMenu button'), function (b) {
    b.onclick = function () {
      Array.prototype.forEach.call(document.querySelectorAll('#bbSpeedMenu button'), function (x) {
        x.classList.remove('on'); x.setAttribute('aria-selected', 'false');
      });
      b.classList.add('on'); b.setAttribute('aria-selected', 'true');
      if (spMenu) spMenu.hidden = true;
      if (spBtn) spBtn.setAttribute('aria-expanded', 'false');
      var now = Date.now();
      var el = Math.max(0, (now - BB.t0) * (BB.speed || 1));
      BB.speed = parseFloat(b.getAttribute('data-speed')) || 1;
      BB.t0 = now - el / BB.speed;
      if (BB.audio) { try { BB.audio.playbackRate = BB.speed; } catch (e) {} }
      paintSpeed();
    };
  });
  if (BB.raf) cancelAnimationFrame(BB.raf);
  BB.raf = requestAnimationFrame(bbLoop);
}

/* ---------------- مدة السبورة كمصدر حقيقة واحد ----------------
   نفس المصفوفة اللي الساعة بتقرا منها بالحرف: لكل خطوة طول الصوت + ٦٠٠،
   ولو مفيش صوت max(2600, words×380+900). الشريحة في الهيدر بتجمع عليها
   الشرح والكويز بمؤقته — فمفيش رقم بيتحسب في مكانين. */
window.TX_LESSON_BOARD_MS = function (id) {
  var list = (window.TX_DATA && window.TX_DATA.lessons) || [];
  var l = null;
  for (var i = 0; i < list.length; i++) { if (list[i].id === id) { l = list[i]; break; } }
  if (!l) return 0;
  var steps = (l.board && l.board.steps) || [];
  var total = 0;
  for (var k = 0; k < steps.length; k++) {
    var st = steps[k];
    var d = window.TX_DUR && window.TX_DUR[id] && window.TX_DUR[id][st.n];
    var w = String(st.say || '').split(/\s+/).filter(Boolean).length;
    total += d ? Math.max(2600, d + 600) : Math.max(2600, w * 380 + 900);
  }
  return total;
};

function bbUnmount() {
  BB.dead = true;
  if (BB.raf) { cancelAnimationFrame(BB.raf); BB.raf = 0; }
  if (BB.audio) { try { BB.audio.pause(); } catch (e) {} }
}
