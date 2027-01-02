/* ============================================================
   الدرس: تبويبات الشرح · السبورة · الكويز · اسأل
   ============================================================ */
var boardTimer = null;

function screenLesson(lid, tabParam) {
  var l = lessonById(lid);
  if (!l) {
    /* لينك مباشر لدرس: فهرس المادة لسه ما اتحمّلش — نجيبه ونجرّب تاني */
    var code = String(lid).split('-')[0];
    /* بادئة الـid مش بالضرورة كود المادة (chem-5-1 → chem، والمادة chemistry) */
    var sc = (window.TXContent && window.TXContent.subjectOf(code)) || null;
    var realCode = sc ? sc.code : code;
    if (window.TXContent && sc && !TX_SUBJ_INDEXED[realCode]) {
      var s0 = subj(realCode);
      if (s0) subjectLoading(s0);
      window.TXContent.index(realCode).then(function (idx) {
        window.TX_addIndex(realCode, idx.lessons);
        TX_SUBJ_INDEXED[realCode] = true;
        screenLesson(lid, tabParam);
      }).catch(function () { replaceTo('#/library'); });
      return;
    }
    return replaceTo('#/library');
  }
  if (l.pending) return pendingLesson(l);
  if (l._stub && window.TXContent) {
    lessonLoading(l);
    window.TXContent.lesson(lid, l.subject).then(function (full) {
      window.TX_shuffleLesson(full);
      for (var i = 0; i < D.lessons.length; i++) { if (D.lessons[i].id === lid) { D.lessons[i] = full; break; } }
      screenLesson(lid, tabParam);
    }).catch(function () { lessonLoadError(l); });
    return;
  }
  /* أسئلة الدرس من السيرفر: مرة واحدة لكل درس، ولو النت وقع بنكمل بالمخزون */
  if (window.TX_botFill && !l._botFill) {
    l._botFill = 'loading';
    window.TX_botFill(l).then(function (ch) {
      l._botFill = 'done';
      if (ch) screenLesson(lid, tabParam);
    }).catch(function () { l._botFill = 'done'; });
  }
  if (allIds().indexOf(l.subject) < 0) return replaceTo('#/library');
  var tab = tabParam || (hasExp(l) ? 'read' : (((l.board && (l.board.steps || []).length)) ? 'board' : ((l.mode === 'image' || l.mode === 'pages') ? 'page' : 'read')));
  var mode = '';
  if (tab === 'board-full') { tab = 'board'; mode = 'full'; }
  if (['read', 'board', 'quiz', 'ask', 'page'].indexOf(tab) < 0) tab = (isImage ? 'page' : 'read');
  if (tab === 'quiz' && !(l.quiz || []).length) tab = pagesOnly ? 'page' : 'read';
  if (l.mode === 'image' && !tabParam && !hasExp(l)) tab = 'page';
  if (state.last !== lid) { state.last = lid; save(); }

  var s = subj(l.subject);
  var a = lastAttempt(lid);
  var isImage = l.mode === 'image';
  var hasPages = !!((l.source && l.source.pages && l.source.pages.length) || (Array.isArray(l.pages) && l.pages.length));
  /* قسم كتاب = صفحات بس: مفيش شرح ولا سبورة ولا كويز — التابات بتتشال بدل ما تبان فاضية */
  var pagesOnly = !hasExp(l) && ((l.mode === 'pages') || (l.mode === 'image' && hasPages && !(l.sections || []).length && !(l.board && (l.board.steps || []).length)));
  var hasQuiz = (l.quiz || []).length > 0;
  var hasBoard = !!(l.board && (l.board.steps || []).length);
  var tabDefs = pagesOnly
    ? [{ id: 'page', label: 'الصفحات', ico: 'book' }]
        .concat(hasBoard ? [{ id: 'board', label: 'السبورة', ico: 'board' }] : [])
        .concat(hasQuiz ? [{ id: 'quiz', label: 'الكويز', ico: 'question' }] : [])
        .concat([{ id: 'ask', label: 'اسأل', ico: 'chat' }])
    : [{ id: 'read', label: 'الشرح', ico: 'read' },
       { id: 'board', label: 'السبورة', ico: 'board' }]
      .concat((l.quiz || []).length ? [{ id: 'quiz', label: 'الكويز', ico: 'question' }] : [])
      .concat([{ id: 'ask', label: 'اسأل', ico: 'chat' }]);
  var tabs = tabDefs.map(function (t) {
    return '<button type="button" role="tab" aria-selected="' + (tab === t.id ? 'true' : 'false') + '" class="' + (tab === t.id ? 'on' : '') + '" data-go="#/lesson/' + lid + '/' + t.id + '">' +
      icon(t.ico) + '<span>' + t.label + '</span></button>';
  }).join('');

  var chips = '<span class="chip">' + icon('clock') + 'الشرح ~' + arNum(lessonMinutes(l)) + ' دقيقة</span>' +
    ((l.quiz || []).length ? '<span class="chip">' + icon('question') + 'الكويز ' + arNum(Math.min(QUIZ_MAX, (l.quiz || []).length)) + ' سؤال</span>' : '') +
    ((l.source && (l.source.book || (l.source.pages && l.source.pages.length))) ? '<span class="chip">' + icon('book') + 'من الكتاب</span>' : '') +
    (hasPages ? '<button type="button" class="bookbtn' + (tab === 'page' ? ' on' : '') + '" id="btnBook" data-go="#/lesson/' + lid + '/page">' + icon('book') + 'صفحة الكتاب</button>' : '') +
    (a ? '<span class="chip green">' + icon('check') + 'خلصته · ' + ratioTxt(a.score, a.total) + '</span>' : '');

  var body = '';
  if (pagesOnly && tab !== 'page' && tab !== 'ask' && !(tab === 'quiz' && hasQuiz) && !(tab === 'board' && hasBoard)) tab = 'page';
  if (tab === 'page') body = lessonPagesHtml(l, s);
  else if (tab === 'read') body = isImage ? pageOnlyNotice(l) : lessonReadHtml(l, s);
  else if (tab === 'board') body = lessonBoardHtml(l, s, mode);
  else if (tab === 'quiz') body = lessonQuizHtml(l, s);
  else body = lessonAskHtml(l, s);

  var html =
    '<div class="screen">' +
      /* درس صفحات + «اسأل»: شريط التابات مش موجود، فـ«رجوع» بيرجع لصفحة الكتاب مش للمادة */
      topbar(l.title, { back: (pagesOnly && tab === 'ask') ? '#/lesson/' + lid + '/page' : '#/subject/' + l.subject, sub: s.name + (l.unit ? ' · ' + l.unit : '') }) +
      '<div class="lesson-head"><div class="chips">' + chips + '</div></div>' +
      /* دروس الصفحات: مفيش شريط تابات خالص — الـbookview بيغطيه، والزرارين في شريط الكتاب ('رجوع'/'اسأل') هما التنقل */
      ((pagesOnly && !hasQuiz && !hasBoard) ? '' : '<div class="tabs" role="tablist">' + tabs + '</div>') +
      body +
      '<div class="gap-8"></div>' +
    '</div>';

  setScreen(html, { active: 'library', screen: 'lesson', after: function () {
    if (tab === 'board') mountBoard(l, mode);
    if (tab === 'quiz') bindLessonQuiz(l);
    var gp2 = document.getElementById('goPage2');
    if (gp2) gp2.onclick = function () { go('#/lesson/' + l.id + '/page'); };
    if (tab === 'ask') bindAsk(l);
    if (tab === 'read') bindReadProgress(l);
    if (tab === 'page') bindPageViewer(l);
    var bb = document.getElementById('btnBook');
    if (bb) bb.onclick = function () { state.bookOpen = l.id; go('#/lesson/' + l.id + '/page'); };
    var gp = document.getElementById('goPage');
    if (gp) gp.onclick = function () { go('#/lesson/' + l.id + '/page'); };
  } });
}

/* ---------------- حالة التحميل / قيد التجهيز ---------------- */
function lessonLoading(l) {
  var s = subj(l.subject);
  setScreen(
    '<div class="screen">' +
      topbar(l.title, { back: '#/subject/' + l.subject, sub: (s ? s.name : '') }) +
      '<div class="pad" style="padding-top:20px">' +
        '<div style="height:20px;border-radius:8px;background:var(--line);opacity:.35;margin-bottom:14px"></div>' +
        '<div style="height:96px;border-radius:14px;background:var(--line);opacity:.22;margin-bottom:10px"></div>' +
        '<div style="height:96px;border-radius:14px;background:var(--line);opacity:.16"></div>' +
        '<p style="color:var(--muted);font-size:13px;margin-top:18px">بنجيب الدرس من الكتاب…</p>' +
      '</div>' +
    '</div>', { active: 'library', screen: 'lesson' });
}

function lessonLoadError(l) {
  setScreen(
    '<div class="screen">' +
      topbar(l.title, { back: '#/subject/' + l.subject }) +
      '<div class="empty" style="margin-top:30px"><span class="em-i">' + icon('book') + '</span>' +
        '<b>الدرس مش راضي يتحمّل</b>اتأكد إن النت شغال وجرّب تاني.' +
        '<div style="margin-top:14px"><button type="button" class="btn primary" id="lsRetry">جرّب تاني</button></div></div>' +
    '</div>', { active: 'library', screen: 'lesson', after: function () {
      var b = document.getElementById('lsRetry');
      if (b) b.onclick = function () { screenLesson(l.id, 'read'); };
    } });
}

function pendingLesson(l) {
  var s = subj(l.subject);
  setScreen(
    '<div class="screen">' +
      topbar(l.title, { back: '#/subject/' + l.subject, sub: (s ? s.name : '') }) +
      '<div class="empty" style="margin-top:34px">' +
        '<span class="em-i">' + icon('clock') + '</span>' +
        '<b>الدرس ده قيد التجهيز</b>' +
        'شرحه لسه بيتجهّز من كتاب الوزارة. مش بنعرض شرح مش متأكدين منه — مكانه محفوظ وهيتفتح أول ما يخلص.' +
        '<div style="margin-top:14px"><button type="button" class="btn" id="backSubj">ارجع للمادة</button></div>' +
      '</div>' +
    '</div>', { active: 'library', screen: 'lesson', after: function () {
      var b = document.getElementById('backSubj');
      if (b) b.onclick = function () { replaceTo('#/subject/' + l.subject); };
    } });
}

/* درس نصه مش نضيف: بنحوّله لصفحة الكتاب بدل ما نعرض نص مش موثوق */
function pageOnlyNotice(l) {
  return '<div class="empty" style="margin-top:24px"><span class="em-i">' + icon('book') + '</span>' +
    '<b>الدرس ده تقراه من صفحة الكتاب</b>نص الكتاب مش قابل للاستخراج بدقة، فبنعرضلك الصفحة الأصلية زي ما هي — صفر أخطاء.' +
    '<div style="margin-top:14px"><button type="button" class="btn primary" id="goPage">افتح صفحة الكتاب</button></div></div>';
}

/* ---------------- الشرح ---------------- */
function bindReadProgress(l) {
  var bar = document.getElementById('readBar');
  var lab = document.getElementById('readLab');
  if (!bar) return;
  state.read = state.read || {};
  var best = state.read[l.id] || 0;
  function upd() {
    var h = document.documentElement.scrollHeight - window.innerHeight;
    var p = h > 40 ? Math.min(100, Math.round((window.scrollY / h) * 100)) : 100;
    if (p > best) best = p;
    bar.style.width = Math.max(best, 3) + '%';
    if (lab) lab.textContent = 'قرأت ' + arNum(Math.max(best, 0)) + ' من ' + arNum(100);
  }
  window.addEventListener('scroll', upd, { passive: true });
  upd();
  state.read[l.id] = Math.max(best, state.read[l.id] || 0);
  save();
}

/* نص الصفحة اتستخرج آليًا وطلع مبعتر (أعمدة مدموجة / ترتيب مقلوب):
   بنقولها للطالب بصراحة بدل ما نقدّم نص مش مضمون على إنه كتاب. */
function txTextWarn(l) {
  var hasPages = !!(l.source && l.source.pages && l.source.pages.length);
  return '<div class="tx-warn">' + icon('question') +
    '<div><b>النص ده مستخرج آليًا ولسه مش مضمون</b>' +
    'الترتيب والكلمات ممكن يكونوا مبعترين، فماتذاكرش من النص ده لوحده — ' +
    (hasPages ? 'افتح صورة الصفحة من الكتاب وذاكر منها.' : 'استنى نسخة النص المتحققة.') +
    (hasPages ? '<div style="margin-top:10px"><button type="button" class="btn sm primary" data-go="#/lesson/' + l.id + '/page">' + icon('book') + 'افتح صورة الصفحة</button></div>' : '') +
    '</div></div>';
}

/* درس نصه من الكوربس القديم (نسبة كلمات غير معروفة > ٢٥٪): النص بيتشال خالص
   وبنعرض صفحة الكتاب زي ما هي + «الصفحة دي لسه بتتراجع». */
function lessonReviewHtml(l) {
  var hasPages = !!(l.source && l.source.pages && l.source.pages.length);
  return '<div class="empty" style="margin-top:26px"><span class="em-i">' + icon('book') + '</span>' +
    '<b>الصفحة دي لسه بتتراجع</b>' +
    'نص الدرس ده مستخرج آليًا وطلع مش مضمون، فمش بنعرضه. ' +
    (hasPages ? 'اقرا الدرس من صورة الصفحة الأصلية زي ما هي.' : 'صور الصفحات لسه ما وصلتش — الدرس هيتفتح أول ما توصل.') +
    (hasPages ? '<div style="margin-top:14px"><button type="button" class="btn primary" data-go="#/lesson/' + l.id + '/page">' + icon('book') + 'افتح صفحة الكتاب</button></div>' : '') +
    '</div>';
}


  /* جداول Markdown في نص الدرس: صفوف تبدأ بـ | تتحول لجدول حقيقي */
  function mdInline(t) { return bx(String(t)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^\*\s+/, '• '); }
  function mdTable(rows) {
    var cells = rows.filter(function (r) { return !/^\|[\s\-|:]+\|?$/.test(r); })
      .map(function (r) { return r.replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); }); });
    if (!cells.length) return '';
    var head = cells[0];
    var body = [];
    for (var k = 1; k < cells.length; k++) {
      var r = cells[k];
      if (r.length > head.length) {
        /* صف اتلزق فيه صف تاني وقت الاستخراج: نفصل عند الخانة الفاضية */
        var grp = [], cur = [];
        r.forEach(function (c) { if (c === '' && cur.length) { grp.push(cur); cur = []; } else { cur.push(c); } });
        if (cur.length) grp.push(cur);
        if (grp.length > 1) { grp.forEach(function (g) { body.push(g); }); continue; }
      }
      body.push(r);
    }
    var flat = head.join(' ') + ' ' + body.map(function (r) { return r.join(' '); }).join(' ');
    var lat = (flat.match(/[A-Za-z]/g) || []).length, ar = (flat.match(/[\u0621-\u064A]/g) || []).length;
    var dir = (lat > ar * 3 && lat > 20) ? ' dir="ltr"' : '';
    return '<div class="tblwrap"' + dir + '><table class="tbl-md"><thead><tr>' +
      head.map(function (c) { return '<th>' + bx(c) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      body.map(function (r) { return '<tr>' + head.map(function (_, ci) { return '<td>' + bx(r[ci] || '') + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody></table></div>';
  }
  function mdBlocks(arr) {
    var out = [], i = 0;
    while (i < arr.length) {
      if (/^\s*\|/.test(arr[i])) {
        var rows = [];
        while (i < arr.length && /^\s*\|/.test(arr[i])) { rows.push(String(arr[i]).trim()); i++; }
        out.push(mdTable(rows));
      } else {
        var t = String(arr[i]);
        var lat = (t.match(/[A-Za-z]/g) || []).length, ar = (t.match(/[\u0621-\u064A]/g) || []).length;
        var ltr = lat > 12 && ar === 0;
        out.push('<p' + (ltr ? ' dir="ltr" style="text-align:left"' : '') + '>' + mdInline(t) + '</p>');
        i++;
      }
    }
    return out.join('');
  }

/* ---------- الشرح العربي المتحقق (simple / deep / example) ---------- */
var EXP_KIND = { simple: 'ببساطة', deep: 'بالتفصيل', example: 'مثال', intro: 'مقدمة', summary: 'خلاصة' };
function hasExp(l) { return (l.explanations || []).filter(function (e) { return e && String(e.text || '').trim(); }).length > 0; }
function explanationsHtml(l) {
  var list = (l.explanations || []).filter(function (e) { return e && String(e.text || '').trim(); });
  if (!list.length) return '';
  return '<div class="expwrap">' + list.map(function (e) {
    var k = EXP_KIND[String(e.kind || '').trim()] || 'شرح';
    var pg = (e.page == null || e.page === '') ? '' : arNum(e.page);
    var q = String(e.quote || '').trim();
    return '<div class="exp">' +
      '<div class="exp-k"><span>' + h(k) + '</span>' + (pg ? '<span class="exp-p">من الكتاب، ص ' + pg + '</span>' : '') + '</div>' +
      '<p>' + mdInline(e.text) + '</p>' +
      (q ? '<details class="exp-q"><summary>الاقتباس من الكتاب</summary><blockquote>' + mdInline(q) + '</blockquote></details>' : '') +
      '</div>';
  }).join('') + '</div>';
}

function lessonReadHtml(l, s) {
  if ((l.textMode === 'image' || !(l.sections || []).length) && !hasExp(l)) return lessonReviewHtml(l);
  /* المصدر من بيانات الدرس، ولو مش مسجّل بنكتب اسم المادة — مفيش ليبول «توضيحي» خلاص */
  var srcParts = [l.book || s.name, l.unit, l.ref].filter(Boolean);
  var src = h(srcParts.join(' · '));
  var secs = l.sections || [];
  var seenLab = {};
  return (secs.length ? '<div class="toc">' + secs.map(function (sec, i) {
      var lab = String(sec.h || '').trim();
      lab = lab ? (window.TX_AR_DIGITS ? window.TX_AR_DIGITS(lab) : lab) : ('الجزء ' + arNum(i + 1));
      if (seenLab[lab]) { seenLab[lab]++; lab = lab + ' · جزء ' + arNum(seenLab[lab]); } else { seenLab[lab] = 1; }
      return '<button type="button" data-jump="sec' + i + '">' + h(lab) + '</button>';
    }).join('') + '</div>' : '') +
    '<div class="read-progress"><span class="bar"><i id="readBar" style="width:3%"></i></span><span id="readLab">قرأت ' + arNum(0) + ' من ' + arNum(100) + '</span></div>' +
    (l.textQuality === 'bad' ? txTextWarn(l) : '') +
    '<div class="gap-3"></div>' +
    (String(l.intro || '').trim() ? '<div class="intro">' + bx(l.intro) + '</div>' : '') +
    explanationsHtml(l) +
    (hasExp(l) ? '<details class="rawtext"><summary>النص الخام من الكتاب</summary>' : '') +
    secs.map(function (sec, i) {
      return '<div class="card read" id="sec' + i + '"><h3>' + h(sec.h) + (sec.q === 'bad' ? ' <span class="tx-q">نص غير مضمون</span>' : '') + '</h3>' +
        mdBlocks(sec.p) + '</div>';
    }).join('') +
    (hasExp(l) ? '</details>' : '') +
    '<div class="source">' + icon('book') + '<div><b>مصدر الدرس</b><span>' + src + '</span></div></div>' +
    '<div class="pad" style="display:flex;gap:9px">' +
      '<button type="button" class="btn primary" style="flex:1.4" data-go="#/lesson/' + l.id + '/board">' + icon('board') + 'شوف السبورة</button>' +
      ((l.quiz || []).length ? '<button type="button" class="btn" style="flex:1" data-go="#/lesson/' + l.id + '/quiz">' + icon('question') + 'كويز</button>' : '') +
    '</div>' +
    '<div class="toastpad"></div>';
}

/* ---------------- السبورة ---------------- */
/* السبورة بقت شاشة أصلية جوه التطبيق (مش iframe): طباشير حقيقي وكتابة
   بتتكتب مع الصوت. المحرّك في 31-board.js */
function lessonBoardHtml(l, s) {
  if (!l.board || !(l.board.steps || []).length) {
    return '<div class="empty" style="margin-top:26px"><span class="em-i">' + icon('board') + '</span>' +
      '<b>السبورة لسه بتتجهّز</b>الشرح المرسوم على السبورة بيتبني من الكتاب مع الصوت. الدرس ده شرحه لسه ما وصلش لمرحلة السبورة.' +
      '</div>';
  }
  return boardHtml(l);
}

function mountBoard(l, mode) {
  if (!l.board || !(l.board.steps || []).length) return;
  bbMount(l, mode || '');
}

/* ---------------- الكويز داخل الدرس ---------------- */
function lessonQuizHtml(l, s) {
  if (l.mode === 'image' || !(l.quiz || []).length) {
    return '<div class="empty" style="margin-top:24px"><span class="em-i">' + icon('question') + '</span>' +
      '<b>أسئلة الدرس ده بتنزل قريب</b>بنولّد الأسئلة من كتب الوزارة ونراجعها قبل ما تنزل. الدرس نفسه شغال عادي: الشرح وصفحات الكتاب والسبورة.' +
      '<div style="margin-top:14px"><button type="button" class="btn primary" id="goPage2">افتح صفحة الكتاب</button></div></div>';
  }
  var sess = state.session;
  var mine = sess && sess.kind === 'quiz' && sess.lid === l.id;
  if (!mine) {
    return '<div class="card" style="text-align:center;padding:22px">' +
      '<div style="width:54px;height:54px;border-radius:17px;background:' + s.color + '22;color:' + s.color + ';display:grid;place-items:center;margin:0 auto 12px">' + icon('question') + '</div>' +
      '<h3 style="font-size:16px">كويز الدرس</h3>' +
      '<p style="color:var(--muted);font-size:13.5px;line-height:1.85;margin:6px 0 16px">' + arNum(Math.min(QUIZ_MAX, (l.quiz || []).length)) + ' أسئلة في الجلسة' + ((l.quiz || []).length > QUIZ_MAX ? ' (من أصل ' + arNum((l.quiz || []).length) + '، وكل جلسة بتجيب أسئلة جديدة)' : '') + '، والمؤقت ' + minutesWord(Math.min(QUIZ_MAX, (l.quiz || []).length)) + '. في الآخر بتشوف الغلط مع تفسيره.</p>' +
      '<button type="button" class="btn primary block" id="qStart" data-q="start">' + icon('play') + 'ابدأ الكويز</button>' +
      '</div>';
  }
  return sessionHtml(sess, {
    title: 'كويز ' + l.title,
    back: '#/lesson/' + l.id + '/read',
    next: '#/progress'
  });
}

function bindLessonQuiz(l) {
  var st = document.getElementById('qStart');
  if (st) st.onclick = function () { startSession('quiz', l.subject, l.id, ''); };
  bindSession(l);
}

/* ---------------- محرّك الجلسة (كويز وامتحان) ---------------- */
var SEC_PER_Q = { quiz: 60, exam: 75 };

var QUIZ_MAX = 20;   /* أقصى عدد أسئلة في جلسة الكويز الواحدة — الباقي بيفضل في البنك */
function shuffleIn(a) {
  for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function quizSession(l) {
  /* كل الجلسات بتسحب الأسئلة اللي الطالب ما شافهاش الأول؛ لما تخلص، بتبدأ من الأول */
  var all = (l.quiz || []).map(function (q, i) {
    return { q: q.q, options: q.options.slice(), a: q.a, why: q.why, lid: l.id, lt: l.title, qid: q.qid || (l.id + '#' + i) };
  });
  var seen = (state.qseen && state.qseen[l.id]) || [];
  var fresh = all.filter(function (q) { return seen.indexOf(q.qid) < 0; });
  var old = all.filter(function (q) { return seen.indexOf(q.qid) >= 0; });
  if (!fresh.length) { fresh = all; old = []; seen = []; }
  var pick = shuffleIn(fresh).concat(shuffleIn(old)).slice(0, QUIZ_MAX);
  state.qseen = state.qseen || {};
  state.qseen[l.id] = seen.concat(pick.map(function (q) { return q.qid; }));
  if (state.qseen[l.id].length >= all.length) state.qseen[l.id] = [];
  save();
  return pick;
}

function buildQuestions(kind, sid, lid, scope) {
  var out = [];
  var ls = kind === 'quiz'
    ? [lessonById(lid)].filter(Boolean)
    : lessonsOf(sid).filter(function (l) { return !scope || scope === 'all' || l.unit === scope; });
  ls.forEach(function (l) {
    (l.quiz || []).forEach(function (q, qi) {
      out.push({ q: q.q, options: q.options.slice(), a: q.a, why: q.why, lid: l.id, lt: l.title, qid: q.qid || (l.id + '#' + qi) });
    });
  });
  if (kind === 'quiz' && ls[0]) return quizSession(ls[0]);
  if (kind === 'exam') {
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = out[i]; out[i] = out[j]; out[j] = t;
    }
    out = out.slice(0, Math.min(12, out.length));
  }
  return out;
}

function startSession(kind, sid, lid, scope) {
  var qs = buildQuestions(kind, sid, lid, scope);
  if (!qs.length) { toast('مفيش أسئلة كفاية'); return; }
  var secs = SEC_PER_Q[kind] * qs.length;
  state.session = {
    kind: kind, sid: sid, lid: lid || '', scope: scope || '',
    qs: qs, picks: {}, i: 0, startedAt: Date.now(), remaining: secs * 1000, deadline: 0, submitted: false
  };
  save();
  if (kind === 'exam') go('#/exam/' + sid); else render();
}

function pauseSession() {
  var s = state.session;
  if (!s || s.submitted || !s.deadline) return;
  s.remaining = Math.max(0, s.deadline - Date.now());
  s.deadline = 0;
  save();
}
function resumeSession(s) {
  if (!s.deadline) s.deadline = Date.now() + Math.max(1000, s.remaining);
}

function submitSession() {
  var s = state.session;
  if (!s || s.submitted) return;
  var correct = 0, answered = 0;
  s.qs.forEach(function (q, i) {
    if (s.picks[i] == null) return;
    answered++;
    if (s.picks[i] === q.a) correct++;
    var st = state.stats[q.lid] || { r: 0, w: 0 };
    if (s.picks[i] === q.a) st.r++; else st.w++;
    state.stats[q.lid] = st;
  });
  s.submitted = true;
  s.score = correct;
  s.answered = answered;
  s.finishedAt = Date.now();
  s.remaining = Math.max(0, s.deadline ? s.deadline - Date.now() : s.remaining);
  s.deadline = 0;
  markDay();
  if (s.kind === 'quiz' && s.lid) {
    var p = state.progress[s.lid] || {};
    if (!Array.isArray(p.attempts)) p.attempts = [];
    p.attempts.push({ score: correct, total: s.qs.length, answered: answered, at: Date.now() });
    p.done = true;
    p.score = correct;
    p.total = s.qs.length;
    p.at = Date.now();
    state.progress[s.lid] = p;
  } else {
    state.exams.push({ sid: s.sid, scope: s.scope, score: correct, total: s.qs.length, at: Date.now() });
    if (state.exams.length > 80) state.exams = state.exams.slice(-80);
    /* الامتحان بيسجّل تقدّم لكل درس اتسأل فيه كمان */
    var byL = {};
    s.qs.forEach(function (q, i) {
      if (s.picks[i] == null) return;
      var o = byL[q.lid] || (byL[q.lid] = { c: 0, n: 0 });
      o.n++;
      if (s.picks[i] === q.a) o.c++;
    });
    Object.keys(byL).forEach(function (lid) {
      var o = byL[lid];
      var p2 = state.progress[lid] || {};
      if (!Array.isArray(p2.attempts)) p2.attempts = [];
      p2.attempts.push({ score: o.c, total: o.n, answered: o.n, at: Date.now(), fromExam: true });
      p2.done = true; p2.score = o.c; p2.total = o.n; p2.at = Date.now();
      state.progress[lid] = p2;
    });
  }
  save();
}

function sessionHead(s) {
  var total = s.qs.length;
  var answered = Object.keys(s.picks).length;
  return '<div class="session-head">' +
    '<span class="timer" id="sessTimer"></span>' +
    '<span class="seg"><i style="width:' + pct(answered, total) + '%"></i></span>' +
    '<span class="count">' + ratioTxt(answered, total) + '</span>' +
    '</div>';
}

function sessionQuestion(s) {
  var q = s.qs[s.i];
  if (!q) return '';
  var pick = s.picks[s.i];
  var locked = pick != null;
  var opts = q.options.map(function (o, k) {
    var cls = 'opt';
    if (locked) {
      if (k === q.a) cls += ' right';
      else if (k === pick) cls += ' wrong';
    } else if (k === pick) cls += ' sel';
    return '<button type="button" class="' + cls + '" data-opt="' + k + '"' + (locked ? ' disabled' : '') + '>' +
      '<span class="ok">' + icon('check') + '</span><span>' + bx(o) + '</span></button>';
  }).join('');
  return '<div class="qcard">' +
    '<div class="qn"><span>سؤال ' + arNum(s.i + 1) + ' من ' + arNum(s.qs.length) + '</span>' + (locked ? '<span>اتقفل</span>' : '<span>اختار إجابة</span>') + '</div>' +
    '<h3>' + bx(q.q) + '</h3>' + opts +
    (locked ? '<div class="why"><b>' + (pick === q.a ? 'صح. ' : 'الإجابة الصح: ' + bx(q.options[q.a]) + '. ') + '</b>' + bx(q.why) + '</div>' : '') +
    '</div>';
}

function sessionNav(s) {
  var last = s.i + 1 >= s.qs.length;
  var all = Object.keys(s.picks).length >= s.qs.length;
  return '<div class="navrow">' +
    (s.i > 0 ? '<button type="button" class="btn" id="qPrev" data-q="prev">' + icon('right') + 'السابق</button>' : '') +
    (last
      ? '<button type="button" class="btn primary grow" id="qFinish" data-q="finish">' + icon('check') + (all ? 'سلّم واعرف نتيجتك' : 'سلّم') + '</button>'
      : '<button type="button" class="btn primary grow" id="qNext" data-q="next">' + icon('left') + 'السؤال اللي بعده</button>') +
    '</div>';
}

function sessionResult(s, opts) {
  opts = opts || {};
  var total = s.qs.length;
  var p = pct(s.score, total);
  var skipped = total - s.answered;
  var msg = p === 100 ? 'إجابة كاملة. الدرس ده اتقفل.'
    : p >= 80 ? 'ممتاز، ناقصك تفصيلة صغيرة.'
    : p >= 60 ? 'كويس، بس محتاج تراجع الغلط.'
    : 'اقرأ الشرح تاني وجرّب — المحاولة مش بتخسرك حاجة.';
  var wrong = [];
  s.qs.forEach(function (q, i) { if (s.picks[i] !== q.a) wrong.push({ q: q, pick: s.picks[i], i: i }); });
  var review = wrong.map(function (w) {
    var skippedQ = w.pick == null;
    return '<div class="review">' +
      '<div class="rq">' + bx(w.q.q) + '</div>' +
      '<div class="line ' + (skippedQ ? '' : 'bad') + '">' + icon(skippedQ ? 'clock' : 'close') + '<span>' + (skippedQ ? 'سايبها من غير إجابة' : 'إجابتك: ' + bx(w.q.options[w.pick])) + '</span></div>' +
      '<div class="line good">' + icon('check') + '<span>الصح: ' + bx(w.q.options[w.q.a]) + '</span></div>' +
      '<div class="note">' + bx(w.q.why) + '</div>' +
      '<div class="from">' + h(w.q.lt) + '</div>' +
      '</div>';
  }).join('');

  return '<div class="result">' +
    ringSvg(p, 132, '') +
    '<h2>' + (p >= 80 ? 'شغل حلو' : p >= 60 ? 'كمّل كده' : 'محتاج مراجعة') + '</h2>' +
    '<p>' + h(msg) + '</p>' +
    '<div class="stats-inline">' +
      '<div><b style="color:#4ADE80">' + arNum(s.score) + '</b><span>صح</span></div>' +
      '<div><b style="color:var(--red)">' + arNum(s.answered - s.score) + '</b><span>غلط</span></div>' +
      '<div><b>' + arNum(skipped) + '</b><span>سايب</span></div>' +
    '</div>' +
    '</div>' +
    (wrong.length ? '<div class="section-h"><h2>راجع الغلط</h2><p>' + arNum(wrong.length) + ' سؤال</p></div>' + review
      : '<div class="empty"><span class="em-i">' + icon('check') + '</span><b>مفيش غلط</b>كل الأسئلة صح.</div>') +
    '<div class="pad" style="display:flex;gap:9px">' +
      '<button type="button" class="btn" style="flex:1" id="qRetry">' + icon('refresh') + 'جرّب تاني</button>' +
      '<button type="button" class="btn primary" style="flex:1.2" data-go="' + (opts.back || '#/library') + '">' + icon('right') + 'ارجع</button>' +
    '</div>' +
    '<div class="gap-3"></div>' +
    '<div class="pad"><button type="button" class="btn block ghost" data-go="' + (opts.next || '#/progress') + '">' + icon('chart') + 'شوف تقدّمك</button></div>';
}

function sessionHtml(s, opts) {
  opts = opts || {};
  if (s.submitted) return sessionResult(s, opts);
  resumeSession(s);
  return sessionHead(s) + sessionQuestion(s) + sessionNav(s) + '<div class="gap-4"></div>';
}

function bindSession(l) {
  var s = state.session;
  if (!s) return;
  if (s.submitted) {
    var rt = document.getElementById('qRetry');
    if (rt) rt.onclick = function () {
      if (s.kind === 'quiz') startSession('quiz', s.sid, s.lid, '');
      else startSession('exam', s.sid, '', s.scope);
    };
    return;
  }
  resumeSession(s);
  startTimer(s, 'sessTimer', function () { submitSession(); render(); toast('الوقت خلص — اتسلّم لوحده'); });

  Array.prototype.forEach.call(app.querySelectorAll('[data-opt]'), function (b) {
    b.onclick = function () {
      if (s.picks[s.i] != null) return;
      s.picks[s.i] = +b.getAttribute('data-opt');
      save();
      render();
    };
  });
  var nx = document.getElementById('qNext');
  if (nx) nx.onclick = function () { if (s.i + 1 < s.qs.length) { s.i++; save(); render(); } };
  var pv = document.getElementById('qPrev');
  if (pv) pv.onclick = function () { if (s.i > 0) { s.i--; save(); render(); } };
  var sb = document.getElementById('qFinish');
  if (sb) sb.onclick = function () {
    var left = s.qs.length - Object.keys(s.picks).length;
    if (left > 0) {
      confirmSheet({
        title: 'فاضل ' + arNum(left) + ' ' + plural(left, 'سؤال', 'سؤالين', 'أسئلة', 'سؤال'),
        body: 'الأسئلة اللي مش مجاوبة بتتحسب سايب مش غلط، وبتظهرلك في المراجعة.',
        yes: 'سلّم كده',
        onYes: function () { submitSession(); render(); }
      });
      return;
    }
    submitSession(); render();
  };
}
