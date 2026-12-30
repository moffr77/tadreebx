/* ============================================================
   الاختبارات من ملفات الامتحانات الحقيقية (exams-<code>.json)
   درس · وحدة · ترم · منهج كامل — كل سؤال من البنك المتحقق، ومفيش توليد.
   لو البنك مش كفاية: «الامتحان ده لسه مش جاهز — محتاج N سؤال» ومش بنخترع.
   ============================================================ */
var TX_EXAMS = {};
var EXAM_NEED = { lesson: 10, unit: 25, term: 40, final: 50 };

function examQuestion(q) {
  return { q: q.q, options: (q.options || []).slice(), a: q.a, why: q.why || '',
           lid: q.lesson, lt: '', chunk: q.chunk || null };
}

function startExamQuestions(qs, sid, label) {
  if (!qs || !qs.length) { toast('الامتحان ده لسه مش جاهز'); return; }
  state.session = {
    kind: 'exam', sid: sid, lid: '', scope: label || 'all', title: label || '',
    qs: qs, picks: {}, i: 0, startedAt: Date.now(),
    remaining: SEC_PER_Q.exam * qs.length * 1000, deadline: 0, submitted: false
  };
  save();
  go('#/exam/' + sid);
}

function examSetupSheet(sid) {
  var s = subj(sid);
  if (!s) return;
  var total = catReady(sid);
  sheet('<div class="sheet-card"><div class="sheet-h"><b>امتحانات ' + h(s.name) + '</b>' +
    '<button type="button" class="iconbtn" data-close>' + icon('close') + '</button></div>' +
    '<div class="pad" style="padding-top:0"><p id="exLead">بنجهّز الامتحانات من بنك الأسئلة…</p>' +
    '<div class="stack" id="exList" style="gap:8px"></div>' +
    '<div class="gap-4"></div><button type="button" class="btn ghost block" data-close>إلغاء</button></div></div>');

  window.TXContent.exams(sid).then(function (ex) {
    var list = document.getElementById('exList');
    var lead = document.getElementById('exLead');
    if (!list) return;
    var termExams = ex.termExams || [];
    var finalQ = (ex.finalExam || {}).questions || [];
    var unitQ = (ex.unitExams || []).reduce(function (a, u) { return a + u.questions.length; }, 0);
    var readyCount = termExams.reduce(function (a, t) { return a + t.questions.length; }, 0) + finalQ.length + unitQ;
    if (!readyCount) {
      lead.innerHTML = '';
      list.innerHTML = '<div class="empty" style="padding:8px 0"><span class="em-i">' + icon('exam') + '</span>' +
        '<b>الامتحانات بتتجهّز</b>البنك لسه محتاج أسئلة متحققة: ' + arNum(EXAM_NEED.lesson) + ' لامتحان الدرس، ' +
        arNum(EXAM_NEED.unit) + ' للوحدة، ' + arNum(EXAM_NEED.term) + ' للترم، ' + arNum(EXAM_NEED.final) + ' للمنهج. ' +
        'مش بنخترع أسئلة — الامتحان بيفتح أول ما الأسئلة المتحققة تكفي.</div>';
      return;
    }
    lead.innerHTML = 'كل الأسئلة من بنك متحقق من الكتاب. الامتحان بيحفظ نتيجتك في «تقدّمي».';

    var rows = [];
    function row(id, ico, title, sub, qs, label, need) {
      /* البوابة ديناميكية: الأقل من (المطلوب، المتاح) — عشان مفيش امتحان يتقفل للأبد
         لما البنك يبقى أصغر من الحد. لو البنك كبر، البوابة تكبر لوحدها. */
      var gate = Math.min(need || 1, qs.length || 1);
      var enough = qs.length > 0 && qs.length >= gate;
      rows.push('<button type="button" class="pick" ' + (enough ? 'data-ex="' + id + '"' : 'disabled style="opacity:.55"') + '>' +
        '<span class="badge-sq soft">' + icon(ico) + '</span>' +
        '<span class="pk-t"><b>' + h(title) + '</b><span>' + h(sub) + '</span></span>' +
        '<span class="go">' + (enough ? icon('left') : '') + '</span></button>');
      TX_EXAMS[id] = { qs: qs, label: label };
    }
    (ex.unitExams || []).forEach(function (u, i) {
      if (!u.questions.length) return;
      var nm = String(u.unit || '').replace(/^الوحدة\s*\d+\s*[—-]\s*/, '').trim();
      var no = (String(u.unit || '').match(/\d+/) || [''])[0];
      /* لو الحقل فيه كود المادة بدل اسم وحدة، منعرضهوش للطالب */
      if (nm === sid || nm === (s.code || '') || nm === s.name) nm = '';
      row('unit' + i, 'list', no ? ('امتحان الوحدة ' + arNum(no) + (nm ? ' — ' + nm : '')) : ('امتحان وحدة ' + arNum(i + 1) + (nm ? ' — ' + nm : '')),
        u.questions.length + ' سؤال' + (((u.lessons || []).length) ? (' · ' + (u.lessons || []).length + ' درس') : ''),
        u.questions.map(examQuestion), u.unit, EXAM_NEED.unit);
    });
    termExams.forEach(function (t) {
      if (!t.questions.length) return;
      row('term' + t.term, 'exam', 'امتحان الترم ' + (t.term === 1 ? 'الأول' : 'التاني'),
        t.questions.length + ' سؤال من دروس الترم',
        t.questions.map(examQuestion), 'term' + t.term, EXAM_NEED.term);
    });
    if (finalQ.length) {
      row('final', 'award', 'امتحان المنهج الكامل', finalQ.length + ' سؤال من الترمين',
        finalQ.map(examQuestion), 'final', EXAM_NEED.final);
    }

    list.innerHTML = rows.join('');
    Array.prototype.forEach.call(list.querySelectorAll('[data-ex]'), function (b) {
      b.onclick = function () {
        var e = TX_EXAMS[b.getAttribute('data-ex')];
        if (!e) return;
        closeSheet();
        startExamQuestions(e.qs, sid, e.label);
      };
    });
  }).catch(function () {
    var lead = document.getElementById('exLead');
    if (lead) lead.innerHTML = 'مش قادرين نحمّل الامتحانات — اتأكد من النت وجرّب تاني.';
  });
}

/* شاشة الاختبارات: بتعرض امتحانات كل المواد الجاهزة */
function screenTestsWired() {
  var subs = allSubjects().filter(function (s) { return catReady(s.id) > 0 || true; });
  var cards = subs.map(function (s) {
    var ready = catReady(s.id);
    return '<button type="button" class="pick" style="margin-bottom:10px" data-go="#/subject/' + s.id + '">' +
      '<span class="badge-sq" style="background:' + s.color + '">' + h(s.icon) + '</span>' +
      '<span class="pk-t"><b>' + h(s.name) + '</b><span>' + arNum(ready) + ' درس جاهز · ' +
        ((window.TXContent && window.TXContent.manifest && window.TXContent.manifest.counts && window.TXContent.manifest.counts.verifiedQuestions) ? 'امتحانات درس/وحدة/ترم/منهج' : 'الامتحانات بتتجهّز') + '</span></span>' +
      '<span class="pk-go">' + icon('left') + '</span></button>';
  }).join('');
  var counts = (window.TXContent && window.TXContent.manifest && window.TXContent.manifest.counts) || {};
  var bankN = (window.HIDDEN && HIDDEN.exams) ? 0 : (counts.verifiedQuestions || 0);
  var banner = '';
  if (!bankN) {
    banner = '<div class="empty" style="margin-bottom:14px"><span class="em-i">' + icon('exam') + '</span>' +
      '<b>الامتحانات بتتجهّز</b>بنك الأسئلة المتحققة لسه فاضي، فمفيش امتحان يتفتح دلوقتي. ' +
      'الشرح وصفحة الكتاب شغالين عادي — والامتحانات بتفتح لوحدها أول ما الأسئلة توصل.</div>';
  }
  setScreen('<div class="screen">' + topbar('الاختبارات', { sub: bankN ? 'من بنك أسئلة متحقق من الكتاب' : 'بتتجهّز' }) +
    '<div class="pad">' + banner +
    (!(window.HIDDEN && HIDDEN.gameNewBank)
      ? '<div class="empty" style="margin-bottom:14px"><span class="em-i">🏃</span><b>ركض سريع</b>أسئلة اللعبة بتنزل قريب — بنولّدها من كتب الوزارة.</div>'
      : '<button type="button" class="pick" id="txGameBtn" style="margin-bottom:14px;background:linear-gradient(135deg,#16a34a22,#22c55e11)">' +
        '<span class="badge-sq" style="background:#22C55E">🏃</span>' +
        '<span class="pk-t"><b>ركض سريع</b><span>لعبة أسئلة من الكتاب — تذاكر وتتسلى</span></span>' +
        '<span class="pk-go">' + icon('left') + '</span></button>') +
    '<p style="color:var(--muted);font-size:13.5px;line-height:1.9;margin-bottom:12px">' +
    (bankN ? 'اختار المادة، وبعدين نوع الامتحان. كل سؤال جوابه موجود في الكتاب، ونتيجتك بتتحفظ في «تقدّمي».'
           : 'اختار المادة تشوف دروسها؛ الامتحانات هتظهر هنا أول ما بنك الأسئلة يكفي.') + '</p>' + cards + '</div>' +
    '<div class="gap-8"></div></div>', { active: 'tests', screen: 'tests', after: function () {
    var g = document.getElementById('txGameBtn');
    if (g) g.onclick = function () { openGame(); };
  } });
}

/* الراوتر بينده screenTests — بنستخدم النسخة الموصولة بملفات الامتحانات */
function screenTests() { return screenTestsWired(); }
