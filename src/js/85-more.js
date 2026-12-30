/* ============================================================
   المزيد
   ============================================================ */
function screenMore() {
  var p = pathOf(state.path);
  var sp = subj(state.spec);
  var ready = myIds().filter(function (id) { return certState(id).passed; });

  var html =
    '<div class="screen">' +
      topbar('المزيد', { sub: 'إعدادات ومعلومات' }) +
      '<div class="pad"><div class="subj-head" style="margin:0 0 4px">' +
        '<span class="wash" style="background:radial-gradient(circle at 86% 10%,rgba(34,197,94,.22),transparent 62%)"></span>' +
        '<div class="hd">' +
          '<span class="badge-sq" style="width:50px;height:50px;border-radius:15px;font-size:19px;background:linear-gradient(150deg,#22C55E,#16A34A)">' + h((state.name || '؟').trim().charAt(0)) + '</span>' +
          '<div style="flex:1;min-width:0"><h1 style="font-size:18px">' + h(state.name) + '</h1>' +
            '<div class="meta">' + h(p ? p.name : '') + (sp ? ' · ' + h(sp.name) : '') + '</div></div>' +
        '</div>' +
        '<div class="progress"><span class="bar"><i style="width:' + overallPct() + '%"></i></span><b>' + arNum(totalDone()) + ' من ' + arNum(totalLessons()) + '</b></div>' +
      '</div></div>' +

      '<div class="section-h"><h2>متابعة</h2></div>' +
      '<div class="rows">' +
        '<button type="button" class="row" data-go="#/progress"><span class="ri">' + icon('chart') + '</span>' +
          '<span class="rt"><b>تقدّمي</b><span>نسبة كل مادة ونقاط محتاجة مراجعة</span></span><span class="go">' + icon('left') + '</span></button>' +
        '<button type="button" class="row" id="certRow"><span class="ri">' + icon('award') + '</span>' +
          '<span class="rt"><b>الشهادات</b><span>' + (ready.length ? arNum(ready.length) + ' شهادة جاهزة' : 'بتتفتح لما تخلص دروس المادة') + '</span></span><span class="go">' + icon('left') + '</span></button>' +
        '<button type="button" class="row" data-go="#/tests"><span class="ri">' + icon('tests') + '</span>' +
          '<span class="rt"><b>الاختبارات</b><span>امتحانات المادة ونتايجها</span></span><span class="go">' + icon('left') + '</span></button>' +
      '</div>' +

      '<div class="section-h"><h2>إعدادات</h2></div>' +
      '<div class="rows">' +
        '<button type="button" class="row" data-go="#/path"><span class="ri">' + icon('pin') + '</span>' +
          '<span class="rt"><b>المسار</b><span>' + h(p ? p.name : 'اختار مسار') + '</span></span><span class="go">' + icon('left') + '</span></button>' +
        '<button type="button" class="row" data-go="#/subjects"><span class="ri">' + icon('book') + '</span>' +
          '<span class="rt"><b>مادة التخصص</b><span>' + h(sp ? sp.name : 'لسه ما اخترتش') + '</span></span><span class="go">' + icon('left') + '</span></button>' +
        '<button type="button" class="row" data-go="#/account"><span class="ri">' + icon('user') + '</span>' +
          '<span class="rt"><b>الملف الشخصي</b><span>الاسم اللي في الشهادة</span></span><span class="go">' + icon('left') + '</span></button>' +
      '</div>' +

      '<div class="section-h"><h2>عن التطبيق</h2></div>' +
      '<div class="rows">' +
        '<div class="row"><span class="ri">' + icon('spark') + '</span><span class="rt"><b>مجاني بالكامل</b><span>مفيش ميزة مدفوعة ولا إعلانات</span></span></div>' +
        '<div class="row"><span class="ri">' + icon('lock') + '</span><span class="rt"><b>بياناتك على جهازك</b><span>مفيش حساب ومفيش سيرفر</span></span></div>' +
        '<div class="row"><span class="ri">' + icon('library') + '</span><span class="rt"><b>المحتوى</b><span>' + arNum(D.lessons.length) + ' درس في ' + arNum(Object.keys(D.subjects).length) + ' مادة</span></span></div>' +
      '</div>' +
      '<div class="gap-3"></div>' +
      '<p class="legal" style="padding:0 var(--pad) 24px">TadreebX · تدريب البكالوريا</p>' +
    '</div>';

  setScreen(html, { active: 'more', screen: 'more', after: function () {
    document.getElementById('certRow').onclick = function () {
      var subs = mySubjects();
      if (subs.length === 1) return go('#/cert/' + subs[0].id);
      sheet('<h3>شهادة أي مادة؟</h3><p>كل مادة ليها شهادة لوحدها. الشهادة بتتفتح لما تخلص كويزات دروسها وتجيب ' + pctTxt(60) + ' على الأقل.</p>' +
        '<div class="stack" style="gap:8px">' + subs.map(function (s) {
          var c = certState(s.id);
          return '<button type="button" class="pick" data-cert="' + s.id + '">' +
            '<span class="badge-sq" style="background:' + s.color + '">' + h(s.icon) + '</span>' +
            '<span class="pk-t"><b>' + h(s.name) + '</b><span>' + (c.passed ? 'جاهزة · ' + pctTxt(c.avg) : (c.complete ? 'محتاجة ' + pctTxt(60) + ' — عندك ' + pctTxt(c.avg) : 'خلصت ' + arNum(c.attempted) + ' من ' + arNum(c.total))) + '</span></span>' +
            '<span class="go">' + icon(c.passed ? 'award' : 'lock') + '</span></button>';
        }).join('') + '</div>' +
        '<div class="gap-4"></div><button type="button" class="btn ghost block" data-close>إلغاء</button>');
      Array.prototype.forEach.call(sheetHost.querySelectorAll('[data-cert]'), function (b) {
        b.onclick = function () { var id = b.getAttribute('data-cert'); closeSheet(); go('#/cert/' + id); };
      });
    };
  } });
}
