/* ============================================================
   التقدّم
   ============================================================ */
function weaknesses() {
  var out = [];
  Object.keys(state.stats).forEach(function (lid) {
    var st = state.stats[lid];
    if (!st) return;
    var n = (st.r || 0) + (st.w || 0);
    if (n < 2) return;
    var acc = (st.r || 0) / n;
    if (acc >= 0.65) return;
    var l = lessonById(lid);
    if (!l || myIds().indexOf(l.subject) < 0) return;
    out.push({ l: l, acc: acc, n: n });
  });
  out.sort(function (a, b) { return a.acc - b.acc; });
  return out;
}
function studyMinutes() {
  var m = 0;
  myIds().forEach(function (sid) {
    lessonsOf(sid).forEach(function (l) { if (isDone(l.id)) m += lessonMinutes(l); });
  });
  return m;
}
function quizAvg() {
  var sum = 0, n = 0;
  myIds().forEach(function (sid) {
    lessonsOf(sid).forEach(function (l) {
      var a = lastAttempt(l.id);
      if (a) { sum += pct(a.score, a.total); n++; }
    });
  });
  return n ? Math.round(sum / n) : 0;
}

function screenProgress() {
  var subs = mySubjects();
  var done = totalDone(), total = totalLessons();
  var avg = quizAvg();
  var weak = weaknesses();
  var mins = studyMinutes();

  var rows = subs.map(function (s) {
    var ls = lessonsOf(s.id), d = doneCount(s.id);
    return '<button type="button" class="prow" data-go="#/subject/' + s.id + '">' +
      '<span class="pt"><b>' + h(s.name) + '</b><span>' + ratioTxt(d, ls.length) + '</span></span>' +
      '<span class="bar"><i style="width:' + pct(d, ls.length) + '%;background:' + s.color + '"></i></span>' +
      '</button>';
  }).join('');

  var weakHtml = weak.length ? weak.slice(0, 4).map(function (w) {
    var s = subj(w.l.subject);
    return '<button type="button" class="weak" data-go="#/lesson/' + w.l.id + '/read">' +
      '<span class="badge-sq" style="width:34px;height:34px;border-radius:11px;font-size:13px;background:' + s.color + '">' + h(s.icon) + '</span>' +
      '<span class="wt"><b>' + h(w.l.title) + '</b><span>' + h(s.name) + ' · ' + arNum(w.n) + ' إجابة</span></span>' +
      '<span class="acc">' + arNum(Math.round(w.acc * 100)) + '٪</span></button>';
  }).join('') : '';

  var lastExams = (state.exams || []).slice(-3).reverse();

  var html =
    '<div class="screen">' +
      topbar('تقدّمي', { back: '#/more', sub: 'محفوظ على جهازك' }) +
      (done === 0
        ? '<div class="overview">' +
            '<span class="ring"><svg width="88" height="88" viewBox="0 0 88 88"><circle cx="44" cy="44" r="34" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="7"/></svg>' +
            '<span class="val">' + arNum(0) + '٪</span></span>' +
            '<span class="ov-t"><b>لسه ما بدأتش</b><span>أول كويز بتخلصه هيظهر هنا فورًا مع نسبة الإجابات الصح.</span></span>' +
          '</div>'
        : '<div class="overview">' +
            '<span class="ring">' + (function () {
              var r = 34, c = 2 * Math.PI * r, off = c * (1 - overallPct() / 100);
              return '<svg width="88" height="88" viewBox="0 0 88 88"><circle cx="44" cy="44" r="' + r + '" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="7"/>' +
                '<circle cx="44" cy="44" r="' + r + '" fill="none" stroke="#E7C878" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg>' +
                '<span class="val">' + arNum(overallPct()) + '٪</span>';
            })() + '</span>' +
            '<span class="ov-t"><b>خلصت ' + arNum(done) + ' من ' + arNum(total) + ' درس</b><span>' +
              (total - done > 0 ? 'فاضل ' + arNum(total - done) + ' درس على ما تكمّل موادك.' : 'خلّصت كل دروس موادك.') + '</span></span>' +
          '</div>') +

      '<div class="stat-grid">' +
        '<div class="stat"><b>' + arNum(done) + '</b><span>درس خلصته</span></div>' +
        '<div class="stat"><b>' + arNum(avg) + '٪</b><span>متوسط آخر محاولة</span></div>' +
        '<div class="stat"><b>' + arNum(weak.length) + '</b><span>درس محتاج مراجعة</span></div>' +
        '<div class="stat"><b>' + arNum(mins) + '</b><span>دقيقة مذاكرة</span></div>' +
      '</div>' +

      '<div class="section-h"><h2>مادة مادة</h2><p>' + arNum(subs.length) + ' مواد</p></div>' +
      '<div class="pad">' + rows + '</div>' +

      (weak.length ? '<div class="section-h"><h2>نقاط محتاجة مراجعة</h2><p>أقل من ٦٥٪</p></div>' +
        '<div class="pad">' + weakHtml + '</div>' : (done ? '<div class="section-h"><h2>نقاط محتاجة مراجعة</h2></div><div class="pad"><div class="card flat" style="margin:0;text-align:center;color:var(--muted);font-size:13px">مفيش درس تحت ' + pctTxt(65) + '. كمّل كده.</div></div>' : '')) +

      (lastExams.length ? '<div class="section-h"><h2>آخر امتحانات</h2><button type="button" class="linkbtn" data-go="#/library">المواد' + icon('left') + '</button></div>' +
        '<div class="pad">' + lastExams.map(function (e) {
          var s = subj(e.sid);
          if (!s) return '';
          return '<div class="prow"><span class="pt"><b>' + h(s.name) + '</b><span>' + arDate(e.at) + '</span></span>' +
            '<span class="pt" style="margin:6px 0 0"><span style="font-family:var(--kufi);font-size:12px;color:var(--muted)">' + (e.scope === 'all' ? 'المادة كلها' : h(e.scope)) + '</span>' +
            '<b style="font-size:13px;color:' + (pct(e.score, e.total) >= 60 ? 'var(--green)' : 'var(--red)') + '">' + ratioTxt(e.score, e.total) + '</b></span></div>';
        }).join('') + '</div>' : '') +

      '<div class="gap-4"></div>' +
      '<p class="legal" style="padding:0 var(--pad) 24px">تقدّمك محفوظ على جهازك. لو مسحت بيانات المتصفح، التقدّم بيتمسح معاها.</p>' +
    '</div>';

  setScreen(html, { active: 'more', screen: 'progress' });
}
