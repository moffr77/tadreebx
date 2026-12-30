/* ============================================================
   الملف الشخصي
   ============================================================ */
function screenAccount() {
  var p = pathOf(state.path);
  var sp = subj(state.spec);
  var done = totalDone();
  var initial = (state.name || '؟').trim().charAt(0);
  var st = streak();

  var html =
    '<div class="screen">' +
      topbar('الملف الشخصي', { sub: 'بياناتك على جهازك' }) +
      '<div class="pad">' +
        '<div class="subj-head" style="margin:0 0 12px;text-align:center;padding:24px 18px">' +
          '<span class="wash" style="background:radial-gradient(circle at 50% 0%,rgba(34,197,94,.25),transparent 62%)"></span>' +
          '<span class="badge-sq" style="width:72px;height:72px;border-radius:24px;font-size:28px;margin:0 auto;background:linear-gradient(150deg,#2EE06A,#16A34A)">' + h(initial) + '</span>' +
          '<h1 style="font-size:20px;margin-top:12px">' + h(state.name) + '</h1>' +
          '<div class="meta">' + h(p ? p.name : 'من غير مسار') + (sp ? ' · ' + h(sp.name) : '') + '</div>' +
          '<div style="display:flex;gap:8px;justify-content:center;margin-top:14px;position:relative">' +
            '<span class="chip green">' + icon('check') + arNum(done) + ' درس</span>' +
            '<span class="chip gold">' + icon('flame') + arNum(st) + ' يوم متتالي</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
      storageBanner() +
      '<div class="section-h"><h2>بياناتك</h2></div>' +
      '<div class="rows">' +
        '<button type="button" class="row" id="editName"><span class="ri">' + icon('edit') + '</span>' +
          '<span class="rt"><b>الاسم</b><span>اللي بيظهر في الشهادة</span></span><span class="go">' + icon('left') + '</span></button>' +
        '<button type="button" class="row" data-go="#/path"><span class="ri">' + icon('pin') + '</span>' +
          '<span class="rt"><b>المسار</b><span>' + h(p ? p.name : 'اختار مسار') + '</span></span><span class="go">' + icon('left') + '</span></button>' +
        '<button type="button" class="row" data-go="#/subjects"><span class="ri">' + icon('book') + '</span>' +
          '<span class="rt"><b>مادة التخصص</b><span>' + h(sp ? sp.name : 'لسه ما اخترتش') + '</span></span><span class="go">' + icon('left') + '</span></button>' +
        '<button type="button" class="row" id="soundRow"><span class="ri">' + icon(AUDIO_READY ? 'volume' : 'mute') + '</span>' +
          '<span class="rt"><b>الصوت</b><span>' + (AUDIO_READY ? 'الشرح بيتقرأ بصوت مصري' : 'الملفات الصوتية مش مضافة') + '</span></span>' +
          '<span class="chip ' + (AUDIO_READY && state.sound ? 'green' : 'line') + '">' + (AUDIO_READY && state.sound ? 'شغال' : 'مقفول') + '</span></button>' +
      '</div>' +
      '<div class="gap-4"></div>' +
      '<div class="pad"><button type="button" class="btn block danger" id="resetBtn">' + icon('trash') + 'امسح تقدّمي وابدأ من جديد</button></div>' +
      '<div class="gap-3"></div>' +
      '<p class="legal" style="padding:0 var(--pad) 24px">TadreebX · تدريب البكالوريا</p>' +
    '</div>';

  setScreen(html, { active: 'account', screen: 'account', after: function () {
    document.getElementById('editName').onclick = function () {
      sheet('<h3>اسمك</h3><p>الاسم ده بيظهر في تقدّمك وفي الشهادة.</p>' +
        '<div class="field" id="nmField"><label class="lab" for="sheetName">الاسم</label>' +
        '<input id="sheetName" type="text" maxlength="40" value="' + h(state.name) + '"></div>' +
        '<div class="gap-4"></div>' +
        '<div class="acts"><button type="button" class="btn primary" id="saveName">احفظ</button>' +
        '<button type="button" class="btn ghost" data-close>إلغاء</button></div>');
      var inp = document.getElementById('sheetName');
      inp.focus();
      document.getElementById('saveName').onclick = function () {
        var v = inp.value.replace(/\s+/g, ' ').trim();
        if (v.length < 2) { document.getElementById('nmField').classList.add('bad'); toast('اكتب حرفين على الأقل'); return; }
        state.name = v; save(); closeSheet(); render(); toast('الاسم اتغيّر');
      };
    };
    document.getElementById('soundRow').onclick = function () {
      if (!AUDIO_READY) { toast('الملفات الصوتية مش مضافة في النسخة دي'); return; }
      state.sound = !state.sound; save(); render();
      toast(state.sound ? 'الصوت شغال' : 'الصوت مقفول');
    };
    document.getElementById('resetBtn').onclick = function () {
      confirmSheet({
        title: 'تبدأ من الأول؟',
        body: 'هيتمسح اسمك ومسارك وتقدّمك ومحادثاتك من الجهاز. الخطوة دي مفيش رجوع فيها.',
        yes: 'امسح كل حاجة',
        danger: true,
        onYes: function () {
          try { localStorage.removeItem(KEY); } catch (e) {}
          state = blank();
          save();
          replaceTo('#/start');
          toast('ابدأ من جديد');
        }
      });
    };
  } });
}
