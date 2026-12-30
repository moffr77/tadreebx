/* ============================================================
   المادة: ترم أول / ترم تاني -> وحدات -> دروس (واللي لسه بيتجهّز مكانه)
   الفهرس بيتحمّل أول مرة بس، وبعد كده بيتقرا من IndexedDB.
   ============================================================ */
var TX_SUBJ_INDEXED = {};

function subjectLoading(s) {
  setScreen(
    '<div class="screen">' +
      topbar(s.name, { back: '#/library', sub: 'بنجهّز الدروس…' }) +
      '<div class="pad" style="padding-top:24px">' +
        '<div class="skel" style="height:18px;border-radius:8px;margin-bottom:12px;opacity:.35;background:var(--line)"></div>' +
        '<div class="skel" style="height:56px;border-radius:14px;margin-bottom:10px;opacity:.25;background:var(--line)"></div>' +
        '<div class="skel" style="height:56px;border-radius:14px;margin-bottom:10px;opacity:.2;background:var(--line)"></div>' +
        '<div class="skel" style="height:56px;border-radius:14px;opacity:.15;background:var(--line)"></div>' +
      '</div>' +
    '</div>', { active: 'library', screen: 'subject' });
}

function subjectError(s, err) {
  setScreen(
    '<div class="screen">' +
      topbar(s.name, { back: '#/library' }) +
      '<div class="empty" style="margin-top:30px">' +
        '<span class="em-i">' + icon('book') + '</span>' +
        '<b>مش قادرين نحمّل دروس ' + h(s.name) + '</b>' +
        'اتأكد إن النت شغال وجرّب تاني.' +
        '<div style="margin-top:14px"><button type="button" class="btn primary" id="subjRetry">جرّب تاني</button></div>' +
      '</div>' +
    '</div>', { active: 'library', screen: 'subject', after: function () {
      var b = document.getElementById('subjRetry');
      if (b) b.onclick = function () { TX_SUBJ_INDEXED[s.id] = false; screenSubject(s.id); };
    } });
}

function screenSubject(sid) {
  var s = subj(sid);
  if (!s) return replaceTo('#/library');

  if (!TX_SUBJ_INDEXED[sid] && window.TXContent) {
    subjectLoading(s);
    window.TXContent.index(sid).then(function (idx) {
      window.TX_addIndex(sid, idx.lessons);
      TX_SUBJ_INDEXED[sid] = true;
      screenSubject(sid);
    }).catch(function (e) { subjectError(s, e); });
    return;
  }

  var cat = window.TXContent ? window.TXContent.subjectOf(sid) : null;
  var terms = (cat && cat.terms && cat.terms.length) ? cat.terms.map(function (t) { return t.term; }) : [1, 2];
  var cur = state.term && terms.indexOf(state.term) >= 0 ? state.term : terms[0];

  var all = lessonsOf(sid);
  /* لو الترم المفتوح مفيهوش ولا درس ليه محتوى، نفتح الترم اللي فيه دروس فعلًا */
  if (!all.some(function (l) { return (l.term || 1) === cur && !l.pending; })) {
    var withContent = terms.filter(function (t) { return all.some(function (l) { return (l.term || 1) === t && !l.pending; }); });
    if (withContent.length) cur = withContent[0];
  }
  var ls = all.filter(function (l) { return (l.term || 1) === cur; });
  var ready = ls.filter(function (l) { return !l.pending; });
  var pend = ls.filter(function (l) { return l.pending; });
  var d = doneCount(sid);
  var total = catCount(sid);
  var p = pct(d, total);
  var avg = avgOf(sid);

  var termChips = terms.map(function (t) {
    var n = all.filter(function (l) { return (l.term || 1) === t; }).length;
    return '<button type="button" role="tab" aria-selected="' + (t === cur ? 'true' : 'false') + '" class="chip ' + (t === cur ? 'on' : '') + '" data-term="' + t + '">' +
      (t === 1 ? 'الترم الأول' : 'الترم التاني') + ' · ' + arNum(n) + ' درس</button>';
  }).join('');

  /* نوع الدرس باين قبل الفتح: قسم من الكتاب (صفحات) ولا درس فيه سبورة وصوت ولا نص */
  function kindOf(l) {
    if (l.mode === 'pages') return { k: 'pages', label: 'صفحات فقط · بدون نص' };
    if (l.mode === 'image') return { k: 'pages', label: 'قسم من الكتاب · صفحات' };
    if (l.audioSteps || (l.board && l.board.steps && l.board.steps.length)) return { k: 'board', label: 'درس · سبورة وصوت' };
    return { k: 'text', label: 'درس · شرح مكتوب' };
  }
  var order = { board: 0, text: 1, pages: 2 };
  var groups = [];
  function unitNo(l) { var m = /(\d+)/.exec(String(l.unit || '')); return m ? +m[1] : 999; }
  ready.slice().sort(function (a, b) {
    var ua = unitNo(a), ub = unitNo(b);
    if (ua !== ub) return ua - ub;
    return order[kindOf(a).k] - order[kindOf(b).k];
  }).forEach(function (l) {
    var u = String(l.unit || '');
    if (!groups.length || groups[groups.length - 1].unit !== u) groups.push({ unit: u, items: [] });
    groups[groups.length - 1].items.push(l);
  });
  var idx = 0;
  var rows = groups.map(function (g) {
    return '<div class="unit-head">' + h(g.unit || 'بدون وحدة') + ' <span>' + arNum(g.items.length) + '</span></div>' +
      g.items.map(function (l) {
        var a = lastAttempt(l.id);
        var k = kindOf(l);
        idx++;
        var href = '#/lesson/' + l.id + (k.k === 'pages' ? '' : '/read');
        return '<button type="button" class="lesson-row k-' + k.k + (a ? ' done' : '') + '" data-go="' + href + '">' +
          '<span class="num">' + arNum(idx) + '</span>' +
          '<span class="lt"><b>' + h(l.title) + '</b><span class="kind">' + h(k.label) + '</span></span>' +
          '<span class="score">' + (a ? arNum(a.score, a.total) : (k.k === 'pages' ? icon('book') : 'لسه')) + '</span></button>';
      }).join('');
  }).join('');

  var pendRows = pend.map(function (l) {
    return '<div class="lesson-row pending" style="opacity:.62">' +
      '<span class="num">' + icon('clock') + '</span>' +
      '<span class="lt"><b>' + h(l.title) + '</b><span>الشرح لسه بيتجهّز من الكتاب</span></span>' +
      '<span class="score"><span class="chip">قيد التجهيز</span></span></div>';
  }).join('');

  var actions = [];
  if (!(window.HIDDEN && HIDDEN.exams)) actions.push({ act: 'exam', ico: 'exam', t: 'امتحان المادة', s: 'أسئلة متحققة من الكتاب · مؤقت · مراجعة الغلط' });
  actions.push({ go: '#/qbank/' + sid, ico: 'question', t: 'بنك الأسئلة', s: 'كتاب الوزارة + بنك امتحن نفسك' });
  actions.push({ act: 'download', ico: 'layers', t: 'تحميل المادة كاملة', s: 'محتاجة تنزيل — بتشتغل بعد كده بدون نت' });
  actions.push({ go: '#/cert/' + sid, ico: 'award', t: 'شهادة إتمام', s: 'باسمك ومسارك ودرجتك' });

  var actionsHtml = actions.map(function (a) {
    return '<button type="button" class="act"' + (a.go ? ' data-go="' + a.go + '"' : ' data-act="' + a.act + '"') + '>' +
      '<span class="ic" style="background:' + s.color + '22;color:' + s.color + '">' + icon(a.ico) + '</span>' +
      '<span class="tx"><b>' + h(a.t) + '</b><span>' + h(a.s) + '</span></span>' +
      '<span class="go">' + icon('left') + '</span></button>';
  }).join('');

  var html =
    '<div class="screen">' +
      topbar(s.name, { back: '#/library', sub: arNum(catReady(sid)) + ' درس جاهز' + (catPending(sid) ? ' · ' + arNum(catPending(sid)) + ' قيد التجهيز' : '') }) +
      '<div class="subj-head">' +
        '<span class="wash" style="background:radial-gradient(circle at 86% 10%,' + s.color + '33,transparent 62%)"></span>' +
        '<div class="hd">' +
          '<span class="badge-sq" style="width:50px;height:50px;border-radius:15px;font-size:19px;background:' + s.color + '">' + h(s.icon) + '</span>' +
          '<div style="flex:1;min-width:0"><h1>' + h(s.name) + '</h1>' +
            '<div class="meta">' + (d ? 'خلصت ' + ratioTxt(d, total) + (avg ? ' · متوسطك ' + pctTxt(avg) : '') : arNum(total) + ' درس') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="progress"><span class="bar"><i style="width:' + p + '%;background:linear-gradient(90deg,' + s.color + ',#84CC16)"></i></span><b>' + arNum(p) + '٪</b></div>' +
      '</div>' +
      '<div class="section-h"><h2>الترم</h2></div>' +
      '<div class="pad" style="display:flex;gap:8px;flex-wrap:wrap">' + termChips + '</div>' +
      '<div class="section-h"><h2>اختار من المادة</h2></div>' +
      '<div class="actions">' + actionsHtml + '</div>' +
      /* العدّ ده للترم المفتوح بس، والعدّ اللي فوق للمادة كلها — بنسمّي كل واحد باسمه */
      ((cat && cat.pendingCount && !ready.length) ? '<div class="pad" style="padding-top:6px"><span class="chip">قيد التجهيز</span></div>' : '') +
      '<div class="section-h"><h2>دروس ' + (cur === 1 ? 'الترم الأول' : 'الترم التاني') + '</h2><p>' +
        arNum(ready.length) + ' جاهز' + (pend.length ? ' · ' + arNum(pend.length) + ' قيد التجهيز' : '') +
        ' · إجمالي المادة ' + arNum(catCount(sid)) + '</p></div>' +
      (ready.length || pend.length
        ? '<div class="lesson-list" style="display:flex;flex-direction:column;gap:9px;padding-inline:var(--pad)">' + rows + pendRows + '</div>'
        : '<div class="empty"><span class="em-i">' + icon('book') + '</span><b>' + (cat && cat.pendingCount ? 'المادة دي قيد التجهيز' : 'دروس الترم ده لسه بتتجهّز') + '</b>' + (cat && cat.pendingCount ? 'هنضيفها قريب.' : 'جرّب الترم التاني.') + '</div>') +
      '<div class="gap-8"></div>' +
    '</div>';

  setScreen(html, { active: 'library', screen: 'subject', after: function () {
    Array.prototype.forEach.call(app.querySelectorAll('[data-term]'), function (b) {
      b.onclick = function () { state.term = +b.getAttribute('data-term'); save(); render(); };
    });
    Array.prototype.forEach.call(app.querySelectorAll('[data-act="exam"]'), function (b) {
      b.onclick = function () { examSetupSheet(sid); };
    });
    Array.prototype.forEach.call(app.querySelectorAll('[data-act="download"]'), function (b) {
      b.onclick = function () { downloadSubjectSheet(sid); };
    });
    /* حالة المادة: «متنزّلة» بدل «محتاجة تنزيل» — من علامة الكاش مش من تخمين */
    if (window.TXContent && window.TXContent.subjectCached) {
      window.TXContent.subjectCached(sid).then(function (m) {
        if (!m) return;
        var row = app.querySelector('[data-act="download"] .tx > span');
        if (row) row.textContent = 'متنزّلة ✓ شغالة بدون نت';
        var b = app.querySelector('[data-act="download"] b');
        if (b) b.textContent = 'المادة على جهازك';
      });
    }
  } });
}

function downloadSubjectSheet(sid) {
  var s = subj(sid);
  var total = catCount(sid);
  var body = '<div class="sheet-card"><div class="sheet-h"><b>تحميل ' + h(s.name) + ' كاملة</b>' +
    '<button type="button" class="iconbtn" data-close>' + icon('close') + '</button></div>' +
    '<div class="pad" style="padding-top:0"><p style="color:var(--muted);font-size:13.5px;line-height:1.9">' +
      'هننزّل دروس المادة وصور صفحاتها على جهازك (' + arNum(catReady(sid)) + ' درس)، وتقدر تذاكرها بعد كده بدون نت.' +
    '</p><div id="dlBar" style="height:8px;border-radius:99px;background:var(--line);overflow:hidden;margin:14px 0">' +
      '<i id="dlFill" style="display:block;height:100%;width:0;background:' + s.color + ';transition:width .2s"></i></div>' +
    '<div id="dlState" style="font-size:12.5px;color:var(--muted)">جاهز للتحميل</div>' +
    '<div style="margin-top:14px"><button type="button" class="btn primary block" id="dlStart">ابدأ التحميل</button></div></div></div>';
  sheet(body);
  var start = document.getElementById('dlStart');
  start.onclick = function () {
    start.disabled = true; start.textContent = 'بنحمّل…';
    window.TXContent.downloadSubject(sid, function (done, all) {
      var f = document.getElementById('dlFill'); if (f) f.style.width = Math.round(100 * done / all) + '%';
      var st = document.getElementById('dlState'); if (st) st.textContent = 'نزّلنا ' + arNum(done) + ' من ' + arNum(all);
    }).then(function () {
      var st = document.getElementById('dlState'); if (st) st.textContent = 'خلص التحميل ✓ المادة شغالة بدون نت';
      start.textContent = 'خلص ✓';
      toast('المادة بقت على جهازك');
    }).catch(function () {
      start.disabled = false; start.textContent = 'جرّب تاني';
      var st = document.getElementById('dlState'); if (st) st.textContent = 'التحميل وقف — اتأكد من النت وجرّب تاني';
    });
  };
}
