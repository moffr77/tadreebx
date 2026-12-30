/* ============================================================
   الرئيسية · المكتبة · المادة
   ============================================================ */
function greetName() {
  var n = String(state.name || '').split(' ')[0];
  return n || 'صاحبي';
}
function firstLessonOf(sid) {
  var ls = lessonsOf(sid);
  return ls.length ? ls[0] : null;
}
var ringSeq = 0;
function ringSvg(p, size, caption) {
  ringSeq++;
  var gid = 'rg' + ringSeq;
  var w = size > 90 ? 9 : 7;
  var r = (size / 2) - w - 1;
  var c = 2 * Math.PI * r;
  var v = Math.min(100, Math.max(0, p));
  var off = c * (1 - v / 100);
  return '<div class="ring" style="width:' + size + 'px;height:' + size + 'px">' +
    '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#22C55E"/><stop offset="1" stop-color="#84CC16"/></linearGradient></defs>' +
      '<circle cx="' + (size / 2) + '" cy="' + (size / 2) + '" r="' + r + '" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="' + w + '"/>' +
      '<circle cx="' + (size / 2) + '" cy="' + (size / 2) + '" r="' + r + '" fill="none" stroke="url(#' + gid + ')" stroke-width="' + w +
        '" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" style="filter:drop-shadow(0 0 7px rgba(34,197,94,.55))"/>' +
    '</svg>' +
    '<div class="val" style="font-size:' + (size > 90 ? 26 : 19) + 'px">' + pctTxt(Math.round(p)) + (caption ? '<small>' + caption + '</small>' : '') + '</div></div>';
}

function screenHome() {
  var subs = allSubjects();
  var last = state.last ? lessonById(state.last) : null;
  if (!last || last.pending || !subj(last.subject)) last = null;
  if (!last) last = firstLessonOf(state.spec) || (subs.length ? firstLessonOf(subs[0].id) : null);
  var done = totalDone(), total = totalLessons();
  var st = streak();
  var lastDone = last ? isDone(last.id) : false;
  var examsCount = (state.exams || []).length;

  var tiles = subs.map(function (s) {
    var n = catCount(s.id), d = doneCount(s.id);
    return '<button type="button" class="tile" style="--c:' + s.color + '44" data-go="#/subject/' + s.id + '">' +
      '<span class="badge-sq" style="background:' + s.color + '">' + h(s.icon) + '</span>' +
      '<b>' + h(s.name) + '</b>' +
      '<span class="tmeta">' + ratioTxt(d, n) + ' دروس</span>' +
      '<span class="thumb"><i style="width:' + pct(d, n) + '%;background:' + s.color + '"></i></span>' +
      '</button>';
  }).join('');

  var html =
    '<div class="screen">' +
      '<div class="home-head">' + logo() +
        '<span class="streak" title="أيام متتالية">' + icon('flame') + '<b>' + arNum(st) + '</b> ' + plural(st, 'يوم', 'يومين', 'أيام', 'يوم') + '</span>' +
      '</div>' +

      '<div class="greet"><h1>أهلاً يا ' + h(greetName()) + '</h1>' +
        '<p>' + (done ? 'خلصت ' + arNum(done) + ' من ' + arNum(total) + ' درس. كمّل من حيث وقفت.' : 'ابدأ أول درس النهاردة — ' + minutesWord(12) + ' وتبقى داخل الجو.') + '</p>' +
      '</div>' +

      '<div class="hero-card">' +
        ringSvg(overallPct(), 104, 'من المنهج') +
        '<div class="hc-t"><b>تقدّمك الكلي</b>' +
          '<span>' + (done ? 'خلصت ' + arNum(done) + ' درس من ' + arNum(total) : 'لسه ما بدأتش، أول خطوة أسهل من اللي فاكرها') + '</span>' +
          '<div class="hc-stats">' +
            '<div><b>' + arNum(done) + '</b><span>درس</span></div>' +
            '<div><b>' + arNum(quizAvg()) + '٪</b><span>متوسط الكويز</span></div>' +
            '<div><b>' + arNum(examsCount) + '</b><span>امتحان</span></div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      (last ? '<div class="gap-4"></div><div class="pad">' +
        '<button type="button" class="continue" data-go="#/lesson/' + last.id + '/read">' +
          '<span class="cc">' + icon(lastDone ? 'refresh' : 'play') + '</span>' +
          '<span class="ct"><small>' + (lastDone ? 'راجع تاني' : 'كمّل من حيث وقفت') + '</small>' +
            '<b>' + h(last.title) + '</b>' +
            '<span>' + h(subj(last.subject).name) + ' · ' + minutesWord(lessonMinutes(last)) + '</span></span>' +
          '<span class="cg">' + icon('left') + '</span>' +
        '</button></div>' : '') +

      '<div class="section-h"><h2>موادك</h2><button type="button" class="linkbtn" data-go="#/library">المكتبة' + icon('left') + '</button></div>' +
      '<div class="tiles">' + tiles + '</div>' +

      (last ? '<div class="gap-4"></div><div class="pad">' +
        '<button type="button" class="teacher" data-go="#/lesson/' + last.id + '/ask" style="width:100%">' +
          '<span class="av">' + ROBOT + '</span>' +
          '<span style="flex:1;text-align:start"><b>المعلم الذكي</b><span>اسأل عن أي حاجة في الدرس، وبيجاوبك من نصه</span></span>' +
          '<span class="go" style="color:var(--muted-2)">' + icon('left') + '</span>' +
        '</button></div>' : '') +

      storageBanner() +
      '<div class="gap-8"></div>' +
    '</div>';

  setScreen(html, { active: 'home', screen: 'home' });
}

function screenLibrary() {
  var subs = allSubjects();
  var cards = subs.map(function (s) {
    var n = catCount(s.id), ready = catReady(s.id), pend = catPending(s.id), d = doneCount(s.id);
    return '<button type="button" class="pick" style="margin-bottom:10px" data-go="#/subject/' + s.id + '">' +
      '<span class="bar-accent" style="background:' + s.color + '"></span>' +
      '<span class="badge-sq" style="background:' + s.color + '">' + h(s.icon) + '</span>' +
      '<span class="pk-t"><b>' + h(s.name) + '</b>' +
        '<span>' + arNum(ready) + ' درس جاهز' + (pend ? ' · ' + arNum(pend) + ' قيد التجهيز' : '') + (d ? ' · خلصت ' + arNum(d) : '') + '</span>' +
        '<span class="bar" style="margin-top:8px;display:block"><i style="width:' + pct(d, n) + '%;background:' + s.color + '"></i></span>' +
      '</span>' +
      '<span class="pk-go">' + icon('left') + '</span></button>';
  }).join('');

  var html =
    '<div class="screen">' +
      topbar('المكتبة', { sub: 'مواد مسار ' + ((pathOf(state.path) || {}).name || '') }) +
      '<div class="pad" style="margin-bottom:14px"><p style="color:var(--muted);font-size:13.5px;line-height:1.85">تلات مواد مشتركة ومادة تخصص واحدة. اضغط على أي مادة تشوف دروسها.</p></div>' +
      '<div class="pad">' + cards + '</div>' +
      '<div class="gap-2"></div>' +
      '<div class="pad" style="display:flex;gap:9px">' +
        '<button type="button" class="btn sm" style="flex:1" data-go="#/subjects">' + icon('edit') + 'مادة التخصص</button>' +
        '<button type="button" class="btn sm" style="flex:1" data-go="#/path">' + icon('pin') + 'المسار</button>' +
      '</div>' +
      '<div class="gap-8"></div>' +
    '</div>';
  setScreen(html, { active: 'library', screen: 'library' });
}

