/* ============================================================
   46-qbank — بنك أسئلة كتب الوزارة (عربي ج١/ج٢ · كيمياء ج٢)
   ٥٢٨ سؤال مربوطين بدروس التطبيق، وكل سؤال معاه شرح مقتبس من الكتاب
   ورقم الصفحة المطبوع. الأسئلة بتتحمّل مع المحتوى وبتتكاش في IndexedDB،
   فبتشتغل من غير نت بعد التنزيل.
   ============================================================ */
var QB = { code: '', lessonId: '', qs: [], i: 0, score: 0, answered: false, picked: -1, all: null };
var QB_ATTEMPT = 0;
/* تبديل ثابت لكل محاولة: البذرة = معرّف السؤال + رقم المحاولة.
   البنك الأصلي كان فيه نمط دوري (1,2,3,0...) — ده بيكسره في كل محاولة. */
function qbPerm(seed, n) {
  var h = 2166136261;
  for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = (h * 16777619) >>> 0; }
  var idx = [], k;
  for (k = 0; k < n; k++) idx.push(k);
  var rnd = h || 1;
  for (k = n - 1; k > 0; k--) {
    rnd = (Math.imul(rnd, 1103515245) + 12345) >>> 0;
    var j = rnd % (k + 1);
    var t = idx[k]; idx[k] = idx[j]; idx[j] = t;
  }
  return idx;
}

function qbBank() {
  return window.TXContent.quizBank();
}

/* بنك «امتحن نفسك» بينزل جوّه بنك الدرس نفسه: أسئلة الدرس = أسئلة الكتاب + أسئلة امتحن نفسك.
   الدروس اللي مالهاش درس في التطبيق بتفضل في «بنك المادة» (groups بدون appLesson). */
function qbMergedBank(code, bank) {
  return window.TXContent.term2(code).then(function (emb) {
    var merged = { lessons: {} };
    Object.keys(bank.lessons || {}).forEach(function (k) {
      var b = bank.lessons[k];
      merged.lessons[k] = { title: b.title, q: (b.q || []).slice() };
    });
    if (emb) (emb.groups || []).forEach(function (g) {
      if (!g.appLesson) return;
      var t = merged.lessons[g.appLesson];
      if (!t) { t = merged.lessons[g.appLesson] = { title: g.title, q: [] }; }
      t.q = t.q.concat(g.q);
    });
    return merged;
  });
}
function qbEmbGroups(code) {
  return window.TXContent.term2(code).then(function (emb) {
    return (emb && emb.groups || []).filter(function (g) { return !g.appLesson && g.q.length; });
  });
}

/* دروس المادة اللي عندها أسئلة فعلاً — الدروس اللي ملهاش أسئلة ما تظهرش */
function qbLessonsOf(code, bank) {
  return window.TXContent.index(code).then(function (idx) {
    var out = [];
    (idx.lessons || []).forEach(function (l) {
      var b = bank.lessons[l.id];
      if (b && b.q && b.q.length) out.push({ id: l.id, title: l.title || b.title, n: b.q.length, term: l.term });
    });
    return out;
  });
}

function screenQuizBank(code, lessonId) {
  /* مسارين جوّه نفس الراوت: /emb = بنك المادة، /<code>-gN = درس من بنك امتحن نفسك */
  if (lessonId === 'emb') return screenEmbBank(code);
  if (lessonId && new RegExp('^' + code + '-g[0-9]+$').test(lessonId)) return screenEmbGroup(code, lessonId);
  var s = subj(code);
  setScreen('<div class="screen">' + topbar('بنك الأسئلة', { back: '#/subject/' + code, sub: s ? s.name : '' }) +
    '<div class="pad"><div class="empty"><span class="em-i">' + icon('question') + '</span><b>بنحمّل البنك…</b>لحظة واحدة</div></div></div>',
    { active: 'library', screen: 'qbank' });

  qbBank().then(function (raw) {
    return qbMergedBank(code, raw);
  }).then(function (bank) {
    if (lessonId) return qbSetup(code, lessonId, bank);
    return Promise.all([qbLessonsOf(code, bank), qbEmbGroups(code)]).then(function (both) {
      var ls = both[0], gs = both[1];
      var total = ls.reduce(function (a, x) { return a + x.n; }, 0) + gs.reduce(function (a, g) { return a + g.q.length; }, 0);
      var nLessons = ls.length + gs.length;
      var rows = ls.map(function (l) {
        return '<button type="button" class="act" data-go="#/qbank/' + code + '/' + l.id + '">' +
          '<span class="ic" style="background:' + (s ? s.color : '#22C55E') + '22;color:' + (s ? s.color : '#22C55E') + '">' + icon('question') + '</span>' +
          '<span class="tx"><b>' + h(l.title) + '</b><span>' + arNum(l.n) + ' سؤال من الكتاب</span></span>' +
          '<span class="go">' + icon('left') + '</span></button>';
      }).join('');
      var html = '<div class="screen">' + topbar('بنك الأسئلة', { back: '#/subject/' + code, sub: s ? s.name : '' }) +
        '<div class="pad" style="padding-top:6px"><p style="color:var(--muted);font-size:13.5px;line-height:1.9;margin:0">' +
        'أسئلة من كتاب الوزارة ومن بنك «امتحن نفسك»، وكل سؤال معاه مصدره من الكتاب. ' +
        arNum(total) + ' سؤال في ' + arNum(nLessons) + ' درس.</p></div>' +
        '<div id="embCard"></div>' +
        (ls.length ? '<div class="actions">' + rows + '</div>' : '') +
        (!ls.length && !gs.length ? '<div class="pad"><div class="empty"><span class="em-i">' + icon('book') + '</span><b>أسئلة المادة دي بتنزل قريب</b>بنولّد الأسئلة من كتب الوزارة وبنراجعها قبل ما تنزل. الشرح وصفحات الكتاب شغالين عادي.</div></div>' : '') +
        '<div class="gap-8"></div></div>';
      setScreen(html, { active: 'library', screen: 'qbank', after: function () { qbEmbCardFill(code); } });
    });
  }).catch(function (e) {
    setScreen('<div class="screen">' + topbar('بنك الأسئلة', { back: '#/subject/' + code }) +
      '<div class="pad"><div class="empty"><span class="em-i">' + icon('wifi') + '</span><b>البنك مش متحمّل</b>' +
      'الأسئلة بتتحمّل مع المادة. نزّل المادة الأول وتقدر تحل من غير نت.</div>' +
      '<div style="margin-top:14px"><button type="button" class="btn primary block" data-go="#/subject/' + code + '">افتح المادة</button></div></div></div>',
      { active: 'library', screen: 'qbank' });
  });
}

/* كارت «بنك امتحن نفسك» — بيظهر بس لو فيه أسئلة ملهاش درس في التطبيق */
function qbEmbCardFill(code) {
  var host = document.getElementById('embCard');
  if (!host) return;
  qbEmbGroups(code).then(function (gs) {
    if (!gs.length) { host.innerHTML = ''; return; }
    var n = gs.reduce(function (a, g) { return a + g.q.length; }, 0);
    host.innerHTML = '<div class="pad" style="padding-bottom:0"><button type="button" class="act" data-go="#/qbank/' + code + '/emb">' +
      '<span class="ic" style="background:#F59E0B22;color:#B45309">' + icon('question') + '</span>' +
      '<span class="tx"><b>بنك «امتحن نفسك»</b><span>' + arNum(n) + ' سؤال في ' + arNum(gs.length) + ' درس — بالوحدة والدرس من الكتاب</span></span>' +
      '<span class="go">' + icon('left') + '</span></button></div>';
  });
}

function screenEmbBank(code) {
  var s = subj(code);
  setScreen('<div class="screen">' + topbar('بنك امتحن نفسك', { back: '#/qbank/' + code, sub: s ? s.name : '' }) +
    '<div class="pad"><div class="empty"><span class="em-i">' + icon('question') + '</span><b>بنحمّل البنك…</b>لحظة واحدة</div></div></div>',
    { active: 'library', screen: 'qbank' });
  qbEmbGroups(code).then(function (gs) {
    if (!gs.length) {
      setScreen('<div class="screen">' + topbar('بنك امتحن نفسك', { back: '#/qbank/' + code, sub: s ? s.name : '' }) +
        '<div class="pad"><div class="empty"><span class="em-i">' + icon('book') + '</span><b>مفيش أسئلة زيادة للمادة دي</b>' +
        'كل أسئلة «امتحن نفسك» ليها دروس في التطبيق، فبتلاقيها جوّه بنك كل درس.</div></div></div>',
        { active: 'library', screen: 'qbank' });
      return;
    }
    var units = [], byUnit = {};
    gs.forEach(function (g) {
      var u = g.unit || 'من غير وحدة';
      if (!byUnit[u]) { byUnit[u] = []; units.push(u); }
      byUnit[u].push(g);
    });
    var total = gs.reduce(function (a, g) { return a + g.q.length; }, 0);
    var body = '<div class="pad" style="padding-top:6px"><p style="color:var(--muted);font-size:13.5px;line-height:1.9;margin:0 0 4px">' +
      arNum(total) + ' سؤال من بنك «امتحن نفسك»، مرتبين بالوحدة والدرس زي الكتاب. ' +
      'الأسئلة دي من دروس مش موجودة في التطبيق، فمفيش ليها شرح — بس مصدرها (الوحدة والقسم) مكتوب مع كل سؤال.</p></div>';
    units.forEach(function (u) {
      body += '<div class="pad" style="padding-top:12px;padding-bottom:2px">' +
        '<div style="font-size:14px;font-weight:700;line-height:1.85">' + h(u) + '</div>' +
        '<div style="font-size:12px;color:var(--muted);margin-top:2px">' + arNum(byUnit[u].length) + ' درس</div></div>' +
        '<div class="actions">' + byUnit[u].map(function (g) {
          return '<button type="button" class="act" data-go="#/qbank/' + code + '/' + g.key + '">' +
            '<span class="ic" style="background:' + (s ? s.color : '#22C55E') + '22;color:' + (s ? s.color : '#22C55E') + '">' + icon('question') + '</span>' +
            '<span class="tx"><b>' + h(g.title) + '</b><span>' + arNum(g.q.length) + ' سؤال</span></span>' +
            '<span class="go">' + icon('left') + '</span></button>';
        }).join('') + '</div>';
    });
    setScreen('<div class="screen">' + topbar('بنك امتحن نفسك', { back: '#/qbank/' + code, sub: s ? s.name : '' }) +
      body + '<div class="gap-8"></div></div>', { active: 'library', screen: 'qbank' });
  });
}

function screenEmbGroup(code, key) {
  var s = subj(code);
  window.TXContent.term2(code).then(function (emb) {
    var g = (emb && emb.groups || []).filter(function (x) { return x.key === key; })[0];
    if (!g) { go('#/qbank/' + code + '/emb'); return; }
    var n = g.q.length;
    var opts = [5, 10, 20, n].filter(function (x, i, a) { return x <= n && a.indexOf(x) === i; });
    var btns = opts.map(function (x) {
      return '<button type="button" class="btn block" data-n="' + x + '" style="margin-bottom:9px">' +
        (x === n ? 'كل الأسئلة (' + arNum(x) + ')' : arNum(x) + ' أسئلة') + '</button>';
    }).join('');
    var html = '<div class="screen">' + topbar(g.title, { back: '#/qbank/' + code + '/emb', sub: (s ? s.name + ' · ' : '') + (g.unit || '') }) +
      '<div class="pad" style="padding-top:6px"><p style="color:var(--muted);font-size:13.5px;line-height:1.9;margin:0 0 14px">' +
      arNum(n) + ' سؤال من الكتاب. اختار عدد الأسئلة اللي تحلها.</p>' + btns + '</div><div class="gap-8"></div></div>';
    setScreen(html, { active: 'library', screen: 'qbank', after: function () {
      Array.prototype.forEach.call(app.querySelectorAll('[data-n]'), function (b2) {
        b2.onclick = function () {
          var bank = { lessons: {} };
          bank.lessons[key] = { title: g.title, q: g.q, unit: g.unit, emb: 1 };
          qbStart(code, key, +b2.getAttribute('data-n'), bank);
        };
      });
    } });
  });
}

function qbSetup(code, lessonId, bank) {
  var b = bank.lessons[lessonId];
  var s = subj(code);
  if (!b || !b.q.length) { go('#/qbank/' + code); return; }
  var n = b.q.length;
  var opts = [5, 10, 20, n].filter(function (x, i, a) { return x <= n && a.indexOf(x) === i; });
  var btns = opts.map(function (x) {
    return '<button type="button" class="btn block" data-n="' + x + '" style="margin-bottom:9px">' +
      (x === n ? 'كل الأسئلة (' + arNum(x) + ')' : arNum(x) + ' أسئلة') + '</button>';
  }).join('');
  var html = '<div class="screen">' + topbar(b.title, { back: '#/qbank/' + code, sub: s ? s.name : '' }) +
    '<div class="pad" style="padding-top:6px"><p style="color:var(--muted);font-size:13.5px;line-height:1.9;margin:0 0 14px">' +
    arNum(n) + ' سؤال من الكتاب. اختار عدد الأسئلة اللي تحلها.</p>' + btns + '</div><div class="gap-8"></div></div>';
  setScreen(html, { active: 'library', screen: 'qbank', after: function () {
    Array.prototype.forEach.call(app.querySelectorAll('[data-n]'), function (b2) {
      b2.onclick = function () { qbStart(code, lessonId, +b2.getAttribute('data-n'), bank); };
    });
  } });
}

function qbStart(code, lessonId, count, bank) {
  var all = bank.lessons[lessonId].q.slice();
  /* خلط ثابت لكل محاولة: الترتيب بيتغيّر، والاختيارات الصح بتتوزّع */
  for (var i = all.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = all[i]; all[i] = all[j]; all[j] = t; }
  QB_ATTEMPT++;
  var picked = all.slice(0, Math.min(count, all.length)).map(function (q) {
    var perm = qbPerm(String(q[0]) + '|' + QB_ATTEMPT, q[2].length);
    var opts = perm.map(function (k) { return q[2][k]; });
    return [q[0], q[1], opts, perm.indexOf(q[3]), q[4], q[5]];
  });
  QB = { code: code, lessonId: lessonId, qs: picked, i: 0, score: 0, answered: false, picked: -1, all: bank.lessons[lessonId] };
  qbRender();
}

function qbRender() {
  var q = QB.qs[QB.i];
  if (!q) return qbFinish();
  var s = subj(QB.code);
  var [qid, stem, opts, correct, page, evidence] = q;
  var optHtml = opts.map(function (o, k) {
    var cls = 'btn block';
    if (QB.answered) {
      if (k === correct) cls += ' ok';
      else if (k === QB.picked) cls += ' bad';
    }
    return '<button type="button" class="' + cls + '" data-opt="' + k + '" style="margin-bottom:9px;text-align:start">' +
      '<b style="margin-inline-end:6px">' + arNum(k + 1) + ')</b> ' + h(o) + '</button>';
  }).join('');
  var exp = '';
  if (QB.answered) {
    exp = '<div class="pad" style="padding-top:4px"><div style="border:1px solid var(--line);border-radius:14px;padding:12px">' +
      '<div style="font-size:13px;color:var(--muted);margin-bottom:6px">' +
      (QB.picked === correct ? '✓ إجابة صح' : '✗ الإجابة الصح: ' + arNum(correct + 1)) + '</div>' +
      (evidence ? '<div style="font-size:13.5px;line-height:1.9">' + h(evidence) + '</div>' : '') +
      (QB.all && QB.all.emb ? '<div style="font-size:12.5px;color:var(--muted);margin-top:6px">' +
        (QB.all.unit ? h(QB.all.unit) : '') + (q[6] ? ' · ' + h(q[6]) : '') + '</div>' : '') +
      /* رقم الصفحة بيتخزن للتحقق ومش بيتعرض للطالب خالص */
      '</div></div>';
  }
  var html = '<div class="screen">' + topbar(QB.all.title, { back: '#/qbank/' + QB.code, sub: (s ? s.name + ' · ' : '') + 'سؤال ' + arNum(QB.i + 1) + ' من ' + arNum(QB.qs.length) }) +
    '<div class="pad" style="padding-top:6px"><div style="font-size:15px;line-height:1.95;margin-bottom:14px">' + h(stem) + '</div>' + optHtml + '</div>' + exp +
    '<div class="pad"><button type="button" class="btn primary block" id="qbNext"' + (QB.answered ? '' : ' disabled') + '>' +
    (QB.i + 1 >= QB.qs.length ? 'النتيجة' : 'السؤال اللي بعده') + '</button></div><div class="gap-8"></div></div>';
  setScreen(html, { active: 'library', screen: 'qbank', after: function () {
    Array.prototype.forEach.call(app.querySelectorAll('[data-opt]'), function (b) {
      b.onclick = function () {
        if (QB.answered) return;
        QB.picked = +b.getAttribute('data-opt');
        QB.answered = true;
        if (QB.picked === q[3]) QB.score++;
        qbRender();
      };
    });
    var nx = document.getElementById('qbNext');
    if (nx) nx.onclick = function () { QB.i++; QB.answered = false; QB.picked = -1; qbRender(); };
    var pg = document.getElementById('qbPage');
    if (pg) pg.onclick = function () { window.TX_PAGE_START = page; go('#/lesson/' + QB.lessonId + '/page'); };
  } });
}

function qbFinish() {
  var tot = QB.qs.length, sc = QB.score;
  var pctv = tot ? Math.round(sc / tot * 100) : 0;
  var msg = pctv >= 80 ? 'ممتاز، كده جاهز' : (pctv >= 50 ? 'كويس، راجع اللي غلطت فيه' : 'راجع الدرس تاني وحاول مرة كمان');
  setScreen('<div class="screen">' + topbar('نتيجة بنك الأسئلة', { back: '#/qbank/' + QB.code, sub: QB.all.title }) +
    '<div class="pad" style="padding-top:10px;text-align:center">' +
    '<div style="font-size:38px;font-weight:800">' + arNum(sc) + ' / ' + arNum(tot) + '</div>' +
    '<div style="color:var(--muted);margin-top:6px">' + arNum(pctv) + '٪ · ' + msg + '</div>' +
    '<div style="margin-top:18px"><button type="button" class="btn primary block" id="qbAgain">جرّب تاني</button></div>' +
    '<div style="margin-top:9px"><button type="button" class="btn block" data-go="#/qbank/' + QB.code + '">دروس تانية</button></div>' +
    '</div><div class="gap-8"></div></div>', { active: 'library', screen: 'qbank', after: function () {
      var a = document.getElementById('qbAgain');
      if (a) a.onclick = function () { qbSetup(QB.code, QB.lessonId, { lessons: (function () { var o = {}; o[QB.lessonId] = QB.all; return o; })() }); };
    } });
}
