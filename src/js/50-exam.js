/* ============================================================
   الامتحان
   ============================================================ */
function examSetupSheet(sid) {
  var s = subj(sid);
  var ls = lessonsOf(sid);
  if (!ls.length) { toast('مفيش دروس في المادة دي'); return; }
  var units = [];
  ls.forEach(function (l) { if (units.indexOf(l.unit) < 0) units.push(l.unit); });
  var total = 0;
  ls.forEach(function (l) { total += (l.quiz || []).length; });

  sheet('<h3>امتحان ' + h(s.name) + '</h3>' +
    '<p>الامتحان بيتجمّع من أسئلة دروس المادة. عدد الأسئلة ' + arNum(Math.min(12, total)) + '، والمؤقت بيمشي وأنت جوّه الشاشة، وبيقف لو خرجت ويرجع لما ترجع.</p>' +
    '<div class="stack" style="gap:8px">' +
      '<button type="button" class="pick" id="exAll"><span class="badge-sq" style="background:' + s.color + '">' + icon('exam') + '</span>' +
        '<span class="pk-t"><b>على المادة كلها</b><span>حتى ' + arNum(Math.min(12, total)) + ' سؤال من كل الدروس</span></span>' +
        '<span class="go">' + icon('left') + '</span></button>' +
      units.map(function (u) {
        var n = 0;
        ls.filter(function (l) { return l.unit === u; }).forEach(function (l) { n += (l.quiz || []).length; });
        return '<button type="button" class="pick" data-unit="' + h(u) + '"><span class="badge-sq soft">' + icon('list') + '</span>' +
          '<span class="pk-t"><b>' + h(u) + '</b><span>' + arNum(Math.min(12, n)) + ' سؤال</span></span>' +
          '<span class="go">' + icon('left') + '</span></button>';
      }).join('') +
    '</div>' +
    '<div class="gap-4"></div>' +
    '<button type="button" class="btn ghost block" data-close>إلغاء</button>');

  document.getElementById('exAll').onclick = function () { closeSheet(); startSession('exam', sid, '', 'all'); };
  Array.prototype.forEach.call(sheetHost.querySelectorAll('[data-unit]'), function (b) {
    b.onclick = function () { var u = b.getAttribute('data-unit'); closeSheet(); startSession('exam', sid, '', u); };
  });
}

function screenExam(sid) {
  var s = subj(sid);
  if (!s || allIds().indexOf(sid) < 0) return replaceTo('#/tests');
  var sess = state.session;
  var active = sess && sess.kind === 'exam' && sess.sid === sid;
  /* البنك الجديد (exams-<code>.json): امتحانات درس/وحدة/ترم/منهج.
     الشاشة القديمة كانت بتحسب عدد الأسئلة من كويزات الدروس المخفية فبتطلع «٠ سؤال». */
  if (!active && window.TXContent && typeof examSetupSheet === 'function' && !(window.HIDDEN && HIDDEN.exams)) {
    screenTests();
    return examSetupSheet(sid);
  }
  var body;

  if (active && !sess.submitted) {
    body = sessionHtml(sess, { back: '#/tests', next: '#/progress' });
  } else if (active && sess.submitted) {
    body = sessionResult(sess, { back: '#/tests', next: '#/progress' });
  } else {
    var ls = lessonsOf(sid);
    var total = 0;
    ls.forEach(function (l) { total += (l.quiz || []).length; });
    body = '<div class="card" style="text-align:center;padding:22px">' +
        '<div style="width:56px;height:56px;border-radius:17px;background:' + s.color + '1a;color:' + s.color + ';display:grid;place-items:center;margin:0 auto 12px">' + icon('exam') + '</div>' +
        '<h3 style="font-size:16px">امتحان ' + h(s.name) + '</h3>' +
        '<p style="color:var(--muted);font-size:13.5px;line-height:1.9;margin:6px 0 4px">حتى ' + arNum(Math.min(12, total)) + ' سؤال من دروس المادة، بمؤقت، وفي الآخر مراجعة كاملة للغلط.</p>' +
        '<div class="stats-inline" style="margin-top:14px">' +
          '<div><b>' + arNum(Math.min(12, total)) + '</b><span>سؤال</span></div>' +
          '<div><b>' + arNum(Math.ceil(Math.min(12, total) * 1.25)) + '</b><span>دقيقة</span></div>' +
          '<div><b>' + arNum(ls.length) + '</b><span>درس</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="pad"><button type="button" class="btn primary block" id="exStart">' + icon('play') + 'ابدأ الامتحان</button></div>' +
      '<div class="gap-3"></div>' +
      '<p class="legal" style="padding:0 var(--pad)">لو خرجت من الشاشة المؤقت بيقف، ويرجع لما ترجع. لو عملت تحديث للصفحة الامتحان بيرجع زي ما هو.</p>';
  }

  var html = '<div class="screen">' + topbar('امتحان ' + s.name, { back: '#/tests', sub: active && sess.submitted ? 'النتيجة' : 'مؤقت ومراجعة' }) + body + '<div class="gap-8"></div></div>';
  setScreen(html, { active: 'tests', screen: 'exam', after: function () {
    if (active && !sess.submitted) bindSession(null);
    var st = document.getElementById('exStart');
    if (st) st.onclick = function () { startSession('exam', sid, '', 'all'); };
    var rt = document.getElementById('qRetry');
    if (rt && active && sess.submitted) rt.onclick = function () { startSession('exam', sid, '', sess.scope || 'all'); };
  } });
}

/* ============================================================
   الاختبارات
   ============================================================ */
function screenTests() {
  var subs = mySubjects();
  var rows = subs.map(function (s) {
    var ls = lessonsOf(s.id);
    var total = 0;
    ls.forEach(function (l) { total += (l.quiz || []).length; });
    var ex = (state.exams || []).filter(function (e) { return e.sid === s.id; }).slice(-1)[0];
    return '<button type="button" class="pick" style="margin-bottom:10px" data-test="' + s.id + '">' +
      '<span class="bar-accent" style="background:' + s.color + '"></span>' +
      '<span class="badge-sq" style="background:' + s.color + '">' + h(s.icon) + '</span>' +
      '<span class="pk-t"><b>' + h(s.name) + '</b>' +
        '<span>' + (ex ? 'آخر نتيجة: ' + ratioTxt(ex.score, ex.total) + ' · ' + arDate(ex.at) : 'حتى ' + arNum(Math.min(12, total)) + ' سؤال · ' + arNum(Math.ceil(Math.min(12, total) * 1.25)) + ' دقيقة') + '</span>' +
      '</span>' +
      '<span class="chip ' + (ex ? (pct(ex.score, ex.total) >= 60 ? 'green' : 'red') : 'line') + '">' + (ex ? arNum(pct(ex.score, ex.total)) : 'ابدأ') + '</span></button>';
  }).join('');

  var lastExams = (state.exams || []).slice(-4).reverse();

  var html =
    '<div class="screen">' +
      topbar('الاختبارات', { sub: 'مؤقت ومراجعة كاملة' }) +
      '<div class="pad" style="margin-bottom:14px"><p style="color:var(--muted);font-size:13.5px;line-height:1.85">الامتحان بيتجمّع من أسئلة دروس المادة، والمؤقت بيقف لو خرجت ويرجع لما ترجع.</p></div>' +
      '<div class="pad">' + rows + '</div>' +
      (lastExams.length ? '<div class="section-h"><h2>آخر نتائجك</h2><button type="button" class="linkbtn" data-go="#/progress">التقدّم' + icon('left') + '</button></div>' +
        '<div class="pad">' + lastExams.map(function (e) {
          var s = subj(e.sid);
          if (!s) return '';
          var pr = pct(e.score, e.total);
          return '<div class="prow"><span class="pt"><b>' + h(s.name) + '</b><span>' + arDate(e.at) + '</span></span>' +
            '<span class="pt" style="margin:0"><span style="font-family:var(--kufi);font-size:11.5px;color:var(--muted)">' + (e.scope === 'all' ? 'المادة كلها' : h(e.scope)) + '</span>' +
            '<b style="font-size:13px;color:' + (pr >= 60 ? '#4ADE80' : 'var(--red)') + '">' + ratioTxt(e.score, e.total) + '</b></span></div>';
        }).join('') + '</div>' : '') +
      '<div class="gap-8"></div>' +
    '</div>';

  setScreen(html, { active: 'tests', screen: 'tests', after: function () {
    Array.prototype.forEach.call(app.querySelectorAll('[data-test]'), function (b) {
      b.onclick = function () { examSetupSheet(b.getAttribute('data-test')); };
    });
  } });
}
