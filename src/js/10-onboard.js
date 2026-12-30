/* ============================================================
   شاشات الإعداد: الاسم · المسار · المواد
   ============================================================ */
/* تأكيد الحفظ على زرار التخصص نفسه (بدون ما يتحرّك أي عنصر في الشاشة) */
var specSavedCue = false;

function screenStart() {
  var html =
    '<div class="screen onboard">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:6px">' +
        logo() +
        '<div class="steps" aria-hidden="true"><i class="on"></i><i></i><i></i></div>' +
      '</div>' +
      '<div class="hero">' +
        '<h1>ابدأ باسمك</h1>' +
        '<p class="lede">الاسم ده هو اللي هيظهر في تقدّمك وفي شهادتك. مفيش إيميل ولا كلمة سر، وكل حاجة بتتحفظ على جهازك.</p>' +
        '<div style="margin-top:24px">' +
          '<div class="field" id="nameField">' +
            '<label class="lab" for="nameInput">اسمك</label>' +
            '<input id="nameInput" type="text" inputmode="text" autocomplete="name" placeholder="مثال: محمد أحمد" value="' + h(state.name) + '" maxlength="40">' +
            '<span class="err" id="nameErr">اكتب اسم من حرفين على الأقل</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="foot">' +
        '<button type="button" class="btn primary block" id="nameNext">يلا نبدأ</button>' +
        '<p class="legal" style="margin-top:12px">مجاني بالكامل · من غير إعلانات · من غير حساب</p>' +
      '</div>' +
    '</div>';

  setScreen(html, { nav: false, screen: 'start', after: function () {
    var input = document.getElementById('nameInput');
    var field = document.getElementById('nameField');
    var err = document.getElementById('nameErr');
    function submit() {
      var v = input.value.replace(/\s+/g, ' ').trim();
      if (v.length < 2) {
        field.classList.add('bad');
        err.textContent = v.length ? 'الاسم قصير — اكتب حرفين على الأقل' : 'اكتب اسمك الأول';
        input.focus();
        return;
      }
      field.classList.remove('bad');
      state.name = v;
      save();
      replaceTo('#/path');
    }
    document.getElementById('nameNext').onclick = submit;
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    input.addEventListener('input', function () { field.classList.remove('bad'); });
  } });
}

function screenPath() {
  var selected = state.path || '';
  var editing = !!state.path;
  var html =
    '<div class="screen">' +
      (editing ? topbar('مسارك', { back: '#/account', sub: 'تقدر تغيّره في أي وقت' })
               : '<div class="pad" style="padding-top:18px"><div class="steps" aria-hidden="true"><i></i><i class="on"></i><i></i></div></div>') +
      '<div class="pad" style="padding-top:' + (editing ? '4px' : '16px') + '">' +
        '<h1 style="font-size:' + (editing ? '20px' : '25px') + ';line-height:1.4">اختار مسارك</h1>' +
        '<p style="color:var(--muted);font-size:14.5px;line-height:1.85;margin-top:6px">المسار بيحدد مادة التخصص اللي هتدرسها. المواد المشتركة بتظهر لكل الطلبة في كل المسارات.</p>' +
      '</div>' +
      '<div class="stack" style="gap:9px;padding:18px var(--pad) 0">' +
        D.paths.map(function (p) {
          var names = p.options.map(function (id) { return (D.subjects[id] || {}).name || id; }).join(' أو ');
          return '<button type="button" class="pick" role="radio" aria-checked="' + (selected === p.id ? 'true' : 'false') + '" data-path="' + p.id + '">' +
            '<span class="bar-accent" style="background:' + p.color + '"></span>' +
            '<span class="pk-t"><b>' + h(p.name) + '</b><span>تخصص: ' + h(names) + '</span></span>' +
            '<span class="radio">' + icon('check') + '</span></button>';
        }).join('') +
      '</div>' +
      '<div class="gap-6"></div>' +
      '<div class="pad sticky-cta"><button type="button" class="btn primary block" id="pathNext"' + (selected ? '' : ' disabled') + '>' +
        (selected ? 'كمّل لموادك' : 'اختار مسار الأول') + '</button></div>' +
      '<div class="gap-3"></div>' +
      '<p class="legal" style="padding-bottom:24px">المواد المشتركة: ' + sharedIds().map(function (id) { return h(subj(id).name); }).join(' · ') + '</p>' +
    '</div>';

  setScreen(html, { nav: editing ? 'account' : false, screen: 'path', after: function () {
    Array.prototype.forEach.call(app.querySelectorAll('[data-path]'), function (b) {
      b.onclick = function () {
        selected = b.getAttribute('data-path');
        Array.prototype.forEach.call(app.querySelectorAll('[data-path]'), function (x) {
          x.setAttribute('aria-checked', x.getAttribute('data-path') === selected ? 'true' : 'false');
        });
        var nx = document.getElementById('pathNext');
        if (nx) { nx.disabled = false; nx.textContent = editing ? 'احفظ المسار' : 'كمّل لموادك'; }
      };
    });
    var next = document.getElementById('pathNext');
    if (next) next.onclick = function () {
      if (!selected) { toast('اختار مسار الأول'); return; }
      var p2 = pathOf(selected);
      var keep = state.spec && p2.options.indexOf(state.spec) >= 0;
      var changed = state.path !== selected;
      state.path = selected;
      if (!keep) state.spec = '';
      save();
      replaceTo('#/subjects');
    };
  } });
}

function screenSubjects() {
  var p = pathOf(state.path);
  if (!p) return replaceTo('#/path');
  var shared = sharedIds();
  var chosen = state.spec && p.options.indexOf(state.spec) >= 0 ? state.spec : '';
  /* «وضع التعديل» = المستخدم خلّص الإعداد قبل كده (مش معتمد على وجود التخصص،
     عشان تغيير المسار بيمسح التخصص وميفضلش الشاشة تحوّل لوضع الإعداد من الأول) */
  var editing = !!(state.path && (state.onboarded || state.spec));
  var heading = editing ? 'موادك' : 'موادك الأربعة';
  var pageTitle = editing ? 'اختار تخصصك' : 'موادك الأربعة';

  var sharedHtml = shared.map(function (id) {
    var s = subj(id);
    return '<div class="pick locked" aria-checked="true">' +
      '<span class="badge-sq" style="background:' + s.color + '">' + h(s.icon) + '</span>' +
      '<span class="pk-t"><b>' + h(s.name) + '</b><span>مادة مشتركة · ' + lessonsWord(lessonsOf(id).length) + '</span></span>' +
      '<span class="radio">' + icon('check') + '</span></div>';
  }).join('');

  var specHtml = p.options.map(function (id) {
    var s = subj(id);
    return '<button type="button" class="pick" role="radio" aria-checked="' + (chosen === id ? 'true' : 'false') + '" data-spec="' + id + '">' +
      '<span class="badge-sq" style="background:' + s.color + '">' + h(s.icon) + '</span>' +
      '<span class="pk-t"><b>' + h(s.name) + '</b><span>' + lessonsWord(lessonsOf(id).length) + ' · ' + h(p.name) + '</span></span>' +
      '<span class="radio">' + icon('check') + '</span></button>';
  }).join('');

  var html =
    '<div class="screen">' +
      (editing ? topbar(heading, { back: '#/account', sub: 'مسار ' + p.name })
               : '<div class="pad" style="padding-top:18px"><div class="steps" aria-hidden="true"><i></i><i></i><i class="on"></i></div></div>') +
      '<div class="pad" style="padding-top:' + (editing ? '4px' : '16px') + '">' +
        '<h1 style="font-size:' + (editing ? '20px' : '25px') + ';line-height:1.4">' + h(pageTitle) + '</h1>' +
        '<p style="color:var(--muted);font-size:14.5px;line-height:1.85;margin-top:6px">' +
          (editing ? 'تلات مواد مشتركة ثابتة، ومادة تخصص واحدة من مسار ' + h(p.name) + '.'
                   : 'تلات مواد مشتركة لكل الطلبة، ومادة تخصص واحدة تختارها من اتنين في مسار ' + h(p.name) + '.') +
        '</p>' +
      '</div>' +
      '<div class="section-h"><h2>مواد مشتركة</h2><p>ثابتة لكل المسارات</p></div>' +
      '<div class="stack" style="gap:8px;padding-inline:var(--pad)">' + sharedHtml + '</div>' +
      '<div class="section-h"><h2>مادة التخصص</h2><p>اختار واحدة</p></div>' +
      '<div class="stack" style="gap:8px;padding-inline:var(--pad)">' + specHtml + '</div>' +
      '<div class="gap-6"></div>' +
      '<div class="pad sticky-cta"><button type="button" class="btn primary block" id="specDone"' + (chosen ? '' : ' disabled') + '>' +
        (chosen ? (editing ? (specSavedCue ? 'اتحفظ ✓' : 'احفظ التخصص') : 'افتح التطبيق') : (editing ? 'اختار مادة التخصص' : 'اختار مادة التخصص الأول')) + '</button></div>' +
      '<div class="gap-3"></div>' +
      '<p class="legal" style="padding-bottom:24px">' + (editing ? 'تقدّمك في المواد التانية بيفضل محفوظ.' : 'تقدر تعدّل موادك بعدين من «حسابي».') + '</p>' +
    '</div>';

  setScreen(html, { nav: editing ? 'account' : false, screen: 'subjects', after: function () {
    var picked = chosen;
    if (specSavedCue) {
      specSavedCue = false;
      setTimeout(function () {
        var d = document.getElementById('specDone');
        if (d && !d.disabled) d.textContent = 'احفظ التخصص';
      }, 2000);
    }
    Array.prototype.forEach.call(app.querySelectorAll('[data-spec]'), function (b) {
      b.onclick = function () {
        picked = b.getAttribute('data-spec');
        Array.prototype.forEach.call(app.querySelectorAll('[data-spec]'), function (x) {
          x.setAttribute('aria-checked', x.getAttribute('data-spec') === picked ? 'true' : 'false');
        });
        var done = document.getElementById('specDone');
        done.disabled = false;
        done.textContent = editing ? 'احفظ التخصص' : 'افتح التطبيق';
      };
    });
    document.getElementById('specDone').onclick = function () {
      if (!picked) { toast(editing ? 'اختار مادة التخصص' : 'اختار مادة التخصص الأول'); return; }
      state.spec = picked;
      state.onboarded = true;
      save();
      if (editing) {
        specSavedCue = true;
        replaceTo('#/subjects');
      } else {
        replaceTo('#/home');
        toast('تمام، ' + subj(picked).name + ' جاهزة');
      }
    };
  } });
}
