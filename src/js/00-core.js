/* ============================================================
   TadreebX — النواة: الحالة، التوجيه، الأدوات، الهيكل
   ============================================================ */
/* ══════════════════════════════════════════════════════════════
   قائمة الإخفاء — مكان واحد. أي مصدر أسئلة مش متحقق من كتب الوزارة
   بيتشال من العرض بس (مفيش ملف بيتمسح). شيل الفلاج = المصدر يرجع يظهر.
   ══════════════════════════════════════════════════════════════ */
var HIDDEN = { quizbank: true,   /* بنك الوزارة القديم ٥٨٨ */
               emtehen: true,    /* بنك امتحن نفسك القديم ٤٢٩٣ */
               emtehen2: false,  /* البنك الجديد (الترم التاني) — ده اللي مفتوح */
               lessonQuiz: false, /* كويزات الدروس بقت بتعدّي على فلتر جودة وقت التحميل (qbKeep في data.loader.js) */
               exams: false,     /* امتحانات المادة بتتولّد من البنك الجديد */
               gameOldBank: true, /* بنك اللعبة القديم */
               gameNewBank: true  /* اللعبة ببنك مولّد من البنك الجديد وقت البناء */ };

(function () {
  'use strict';

  var D = window.TX_DATA;
  var KEY = 'tx.v3';
  var AUDIO_BASE = '/maktaba/chalkboard/audio/';
  var AUDIO_READY = false;
  var AUDIO_CHECKED = false;

  /* ---------- خلط ثابت لاختيارات الكويزات (seed ثابت + توزيع متوازن للإجابة الصح) ---------- */
  function hash32(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  /* خلط اختيارات الكويز لدرس واحد — بيتنادى لما الدرس يتحمّل (المحتوى مش مضمّن بقى) */
  function shuffleLessonQuiz(l) {
    if (!l || !l.quiz || !l.quiz.length) return l;
    var rows = [];
    l.quiz.forEach(function (q, qi) {
      if (!q.options || q.options.length < 2 || q._sh || q.sh) return;
      rows.push([q, qi]);
    });
    if (!rows.length) return l;
    var n = rows[0][0].options.length;
    var targets = [];
    for (var i = 0; i < rows.length; i++) targets.push(i % n);
    var trnd = mulberry(hash32('tx-opt-order-v2|' + n));
    for (var ti = targets.length - 1; ti > 0; ti--) {
      var tj = Math.floor(trnd() * (ti + 1));
      var tt = targets[ti]; targets[ti] = targets[tj]; targets[tj] = tt;
    }
    rows.forEach(function (row, idx) {
      var q = row[0], qi = row[1];
      var n2 = q.options.length;
      var target = targets[idx] % n2;
      var correct = q.options[q.a];
      var rest = [];
      for (var i = 0; i < n2; i++) { if (i !== q.a) rest.push(q.options[i]); }
      var rnd = mulberry(hash32(l.id + '|' + qi + '|' + q.q));
      for (var j = rest.length - 1; j > 0; j--) {
        var k = Math.floor(rnd() * (j + 1));
        var t = rest[j]; rest[j] = rest[k]; rest[k] = t;
      }
      var out = [], ri = 0;
      for (var pos = 0; pos < n2; pos++) out[pos] = (pos === target) ? correct : rest[ri++];
      q.options = out;
      q.a = target;
      q._sh = 1;
    });
    return l;
  }
  window.TX_shuffleLesson = shuffleLessonQuiz;
  D.lessons.forEach(shuffleLessonQuiz);

  var app = document.getElementById('app');
  var sheetHost = document.getElementById('sheet');
  var toastEl = document.getElementById('toast');

  /* ---------------- الأرقام والنص ---------------- */
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function arNum(n) { return String(n == null ? '' : n).replace(/[0-9]/g, function (d) { return AR[+d]; }); }
  function h(s) {
    return s == null ? '' : String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  /* عزل المقاطع اللي فيها لاتيني أو رموز رياضية بالـ LRI/PDI */
  var BX = '0-9A-Za-z_\u0660-\u0669\u00B2\u00B3\u00B9\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF\u2070-\u209F';
  /* الأقواس والرموز الكيميائية جزء من المقام نفسه: Ksp = [Ag⁺] × [Cl⁻] لازم يتقري كوحدة */
  var BXI = BX + '\\[\\]\\(\\)\\{\\}\\u221A\u21CC\u21C4\u2192\u2190\u00B7\\.,:×÷=+\\-−%°\\/ \'\u2019';
  var RUN = new RegExp('[\\[\\(\\{]?[' + BX + '](?:[' + BXI + ']*[' + BX + '%\\]\\)\\}])?\\.?', 'g');
  var HAS = /[A-Za-z×÷=+−%\/°]|\d\.\d|[\u00B2\u00B3\u2070-\u209F]/;
  var ARABIC = /[\u0621-\u064A\u0660-\u0669]/;
  /* المسافات جوّه المقطع بتتحول لـ nbsp عشان المقطع ما يتقسمش على سطرين،
     بس لو المقطع طويل (أكتر من ١٨ حرف) بنسيب مسافات عادية عشان يلتف مش يطلع برّا الشاشة */
  function keepRun(m) {
    return '\u2066' + (m.length <= 18 ? m.replace(/ /g, '\u00A0') : m) + '\u2069';
  }
  var SUBD = { '0': '\u2080', '1': '\u2081', '2': '\u2082', '3': '\u2083', '4': '\u2084',
               '5': '\u2085', '6': '\u2086', '7': '\u2087', '8': '\u2088', '9': '\u2089' };
  /* H_2O => H₂O: الشرطة السفلية كانت بتكسر المقطع لثلاث وحدات فالـRTL بيقلبها.
     التحويل بيحصل لعنصر كيميائي بس (H, O, Ca, Fe...) عشان أسماء المتغيرات في دروس
     البرمجة (x_2, _x2) تفضل زي ما هي مكتوبة. */
  var ELEM = /^(H|He|Li|Be|B|C|N|O|F|Ne|Na|Mg|Al|Si|P|S|Cl|Ar|K|Ca|Sc|Ti|V|Cr|Mn|Fe|Co|Ni|Cu|Zn|Ga|Ge|As|Se|Br|Kr|Rb|Sr|Y|Zr|Nb|Mo|Tc|Ru|Rh|Pd|Ag|Cd|In|Sn|Sb|Te|I|Xe|Cs|Ba|La|Ce|Pr|Nd|Pm|Sm|Eu|Gd|Tb|Dy|Ho|Er|Tm|Yb|Lu|Hf|Ta|W|Re|Os|Ir|Pt|Au|Hg|Tl|Pb|Bi|Po|At|Rn)$/;
  function subs(m) {
    return m.replace(/([A-Za-z()]+)_([0-9]+)(?=[A-Z(]|$)/g, function (all, pre, d) {
      var syms = pre.match(/[A-Z][a-z]?/g) || [];
      if (!syms.length || !ELEM.test(syms[syms.length - 1])) return all;
      return pre + d.split('').map(function (c) { return SUBD[c] || c; }).join('');
    });
  }
  function iso(text) {
    var str = subs(String(text == null ? '' : text));
    /* نص كله لاتيني/رياضي من غير أي حرف عربي: يتعزل كوحدة واحدة باتجاه LTR،
       وإلا الأقواس والحدود بتتقلب (Q − Ksp كانت بتطلع Ksp − Q) */
    if (str && !ARABIC.test(str)) return keepRun(str);
    return str.replace(RUN, function (m) { return HAS.test(m) ? keepRun(m) : m; });
  }
  /* الترتيب مهم: العزل الأول وبعده الـescape.
     العكس كان بيقسّم الكيان (&lt;) بعلامات العزل فيظهر مكتوب للطالب */
  var SUP_MARKS = [];
  /* ^(س) => <sup>س</sup>: الأس يطلع مرفوع فعلاً، وعلامة ^ ما تظهرش للطالب */
  function bx(text) {
    SUP_MARKS = [];
    var s0 = String(text == null ? '' : text).replace(/\^\(([^()]{1,24})\)/g, function (_, inner) {
      SUP_MARKS.push(inner); return String.fromCharCode(0xE000 + SUP_MARKS.length - 1);
    });
    return h(iso(s0)).replace(/[\uE000-\uE0FF]/g, function (ch) {
      var i = ch.charCodeAt(0) - 0xE000, inner = SUP_MARKS[i];
      return inner == null ? ch : '<sup>' + h(iso(inner)) + '</sup>';
    });
  }
  function arDate(ts) {
    var d = new Date(ts || Date.now());
    var months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return arNum(d.getDate()) + ' ' + months[d.getMonth()] + ' ' + arNum(d.getFullYear());
  }
  function pctTxt(n) {
    return '<span style="direction:ltr;unicode-bidi:isolate;display:inline-block">' + arNum(n) + '٪</span>';
  }
  function ratioTxt(a, b) {
    return '<span style="direction:ltr;unicode-bidi:isolate;display:inline-block">' + arNum(a) + ' من ' + arNum(b) + '</span>';
  }
  function plural(n, one, two, few, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return few;
    return many;
  }
  function lessonsWord(n) { return arNum(n) + ' ' + plural(n, 'درس', 'درسان', 'دروس', 'درسًا'); }
  function minutesWord(n) { return arNum(n) + ' ' + plural(n, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة'); }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }

  /* ---------------- الأيقونات ---------------- */
  var P = {
    home: '<path d="M3.2 10.6 12 3.4l8.8 7.2"/><path d="M5.6 9.4V20a.9.9 0 0 0 .9.9h11a.9.9 0 0 0 .9-.9V9.4"/>',
    book: '<path d="M4 5.6A2.6 2.6 0 0 1 6.6 3H11v18H6.6A2.6 2.6 0 0 1 4 18.4z"/><path d="M20 5.6A2.6 2.6 0 0 0 17.4 3H13v18h4.4A2.6 2.6 0 0 0 20 18.4z"/>',
    chart: '<path d="M4 20.2h16"/><path d="M7 17V11.5"/><path d="M12 17V7.5"/><path d="M17 17v-3.5"/>',
    user: '<circle cx="12" cy="8.2" r="3.7"/><path d="M4.6 20.4a7.4 7.4 0 0 1 14.8 0"/>',
    play: '<path d="M8.2 5.4v13.2L18.6 12z"/>',
    board: '<rect x="3" y="4" width="18" height="12.4" rx="2.2"/><path d="M12 16.4v3.4"/><path d="M8.4 20.4h7.2"/>',
    shapes: '<rect x="3.4" y="3.6" width="7.6" height="7.6" rx="1.6"/><circle cx="17" cy="7.4" r="3.9"/><path d="M7.6 13.4 12 21H3.2z"/>',
    exam: '<rect x="5" y="4.2" width="14" height="16.6" rx="2.6"/><path d="M9.2 4.2V2.8h5.6v1.4"/><path d="m8.6 12.6 2.1 2.1 4.1-4.2"/>',
    award: '<circle cx="12" cy="9" r="5.4"/><path d="m8.6 13.4-1.5 7 4.9-2.5 4.9 2.5-1.5-7"/>',
    chat: '<path d="M4 6.6A2.6 2.6 0 0 1 6.6 4h10.8A2.6 2.6 0 0 1 20 6.6v6.8a2.6 2.6 0 0 1-2.6 2.6H9.4L4 20z"/>',
    left: '<path d="m14.2 5.8-6.2 6.2 6.2 6.2"/>',
    right: '<path d="m9.8 5.8 6.2 6.2-6.2 6.2"/>',
    check: '<path d="m5 12.8 4.6 4.6L19 6.6"/>',
    clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.4V12l3.1 2"/>',
    lock: '<rect x="5" y="10.4" width="14" height="10.2" rx="2.6"/><path d="M8.4 10.4V8a3.6 3.6 0 0 1 7.2 0v2.4"/>',
    close: '<path d="m6.2 6.2 11.6 11.6M17.8 6.2 6.2 17.8"/>',
    volume: '<path d="M5 9.8v4.4h3.2L12.4 18V6L8.2 9.8z"/><path d="M15.8 9.4a3.6 3.6 0 0 1 0 5.2"/><path d="M18.2 7a7 7 0 0 1 0 10"/>',
    mute: '<path d="M5 9.8v4.4h3.2L12.4 18V6L8.2 9.8z"/><path d="m15.6 9.8 4.4 4.4M20 9.8l-4.4 4.4"/>',
    download: '<path d="M12 3.8v10.4"/><path d="m7.8 10.6 4.2 4.2 4.2-4.2"/><path d="M4.8 18.6h14.4"/>',
    refresh: '<path d="M19.8 12a7.8 7.8 0 1 1-2.3-5.5"/><path d="M20 4.4V10h-5.6"/>',
    trash: '<path d="M4.6 6.8h14.8"/><path d="M9.2 6.8V4.4h5.6v2.4"/><path d="m6.6 6.8 1 13h8.8l1-13"/>',
    edit: '<path d="M4 20h4.2L19 9.2 14.8 5 4 15.8z"/><path d="m13.6 6.2 4.2 4.2"/>',
    spark: '<path d="M12 3.2 13.9 9l5.9 1.8-5.9 1.9L12 18.6l-1.9-5.9L4.2 10.8 10.1 9z"/>',
    target: '<circle cx="12" cy="12" r="8.4"/><circle cx="12" cy="12" r="3.6"/><circle cx="12" cy="12" r=".9" fill="currentColor" stroke="none"/>',
    alert: '<path d="M12 4.2 20.6 19.8H3.4z"/><path d="M12 10v4.2"/><circle cx="12" cy="17.2" r=".8" fill="currentColor" stroke="none"/>',
    send: '<path d="M20 4.2 3.6 10.9l6.3 2.6 2.5 6.4z"/>',
    search: '<circle cx="11" cy="11" r="6.4"/><path d="m15.8 15.8 4.4 4.4"/>',
    list: '<path d="M8.4 6.2h11.4M8.4 12h11.4M8.4 17.8h11.4"/><circle cx="4.6" cy="6.2" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.6" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.6" cy="17.8" r="1.1" fill="currentColor" stroke="none"/>',
    question: '<circle cx="12" cy="12" r="8.4"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.5v.4"/><circle cx="12" cy="17" r=".8" fill="currentColor" stroke="none"/>',
    read: '<path d="M12 6.6C10.4 5 8.3 4.4 4.4 4.4v13c3.9 0 6 .6 7.6 2.2 1.6-1.6 3.7-2.2 7.6-2.2v-13c-3.9 0-6 .6-7.6 2.2z"/><path d="M12 6.6v13"/>',
    pin: '<path d="M12 21s6.4-6 6.4-10.6A6.4 6.4 0 0 0 5.6 10.4C5.6 15 12 21 12 21z"/><circle cx="12" cy="10.2" r="2.3"/>',
    flame: '<path d="M12 3s4.6 4.2 4.6 8.4A4.6 4.6 0 0 1 12 16a4.6 4.6 0 0 1-4.6-4.6C7.4 9.4 9 7.6 12 3z"/><path d="M8.4 17.6c1 1.6 2.2 2.4 3.6 2.4s2.6-.8 3.6-2.4"/>',
    cap: '<path d="M12 4.6 21 9l-9 4.4L3 9z"/><path d="M6.6 11v4.2c0 1.6 2.4 2.8 5.4 2.8s5.4-1.2 5.4-2.8V11"/>',
    library: '<path d="M4 4.8h4.2v14.4H4zM9.9 4.8h4.2v14.4H9.9z"/><path d="m16.4 5.6 3.9 1-3.4 13-3.9-1z"/>',
    tests: '<rect x="4.6" y="3.6" width="14.8" height="16.8" rx="2.8"/><path d="M8.4 8.4h7.2M8.4 12h4.6"/><path d="m8.6 16.2 1.8 1.8 3.6-3.6"/>',
    more: '<circle cx="6" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
    play2: '<circle cx="12" cy="12" r="8.6"/><path d="M10.2 8.8v6.4l5-3.2z"/>',
    layers: '<path d="m12 3.4 8.4 4.2L12 11.8 3.6 7.6z"/><path d="m3.6 12 8.4 4.2L20.4 12"/><path d="m3.6 16.4 8.4 4.2 8.4-4.2"/>',
    bulb: '<path d="M9.4 17.6h5.2"/><path d="M10 20.4h4"/><path d="M12 3.6a5.6 5.6 0 0 0-3.2 10.2v3.8h6.4v-3.8A5.6 5.6 0 0 0 12 3.6z"/>'
  };
  function icon(name, cls) {
    return '<svg class="' + (cls || 'i') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || '') + '</svg>';
  }
  var MARK = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6.4 7.2A2.4 2.4 0 0 1 8.8 4.8h6.4a2.4 2.4 0 0 1 2.4 2.4v4.6a2.4 2.4 0 0 1-2.4 2.4h-2.6L8.8 17v-2.8A2.4 2.4 0 0 1 6.4 11.8z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9.6 8.8h4.8M9.6 11.6h2.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
  function logo(sub) {
    return '<div class="logo"><span class="tx">T<b>X</b><span class="tag">' + icon('cap') + '</span></span>' +
      '<span class="logo-txt">TadreebX<small>' + (sub || 'تدريب البكالوريا') + '</small></span></div>';
  }
  var ROBOT = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="7" width="16" height="12" rx="4" stroke="currentColor" stroke-width="1.7"/><path d="M12 3.2v3.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="12" cy="3" r="1.4" fill="currentColor"/><circle cx="9" cy="12.4" r="1.5" fill="currentColor"/><circle cx="15" cy="12.4" r="1.5" fill="currentColor"/><path d="M9.4 15.8h5.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

  /* ---------------- التخزين ---------------- */
  var storageOK = true;
  function blank() {
    return { v: 3, name: '', path: '', spec: '', onboarded: false, last: '', sound: true, created: Date.now(), progress: {}, stats: {}, chats: {}, exams: [], days: [], session: null };
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return blank();
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return blank();
      var b = blank();
      for (var k in b) if (!(k in s)) s[k] = b[k];
      if (!s.progress || typeof s.progress !== 'object') s.progress = {};
      if (!s.stats || typeof s.stats !== 'object') s.stats = {};
      if (!s.chats || typeof s.chats !== 'object') s.chats = {};
      if (!Array.isArray(s.exams)) s.exams = [];
      if (!Array.isArray(s.days)) s.days = [];
      if (!s.onboarded && s.spec) s.onboarded = true;
      return s;
    } catch (e) { return blank(); }
  }
  var state = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); storageOK = true; }
    catch (e) { storageOK = false; }
  }
  function checkStorage() {
    try { localStorage.setItem('tx.probe', '1'); localStorage.removeItem('tx.probe'); storageOK = true; }
    catch (e) { storageOK = false; }
    return storageOK;
  }

  /* ---------------- الوصول للبيانات ---------------- */
  function subj(id) { return D.subjects[id] || null; }
  function pathOf(id) {
    for (var i = 0; i < D.paths.length; i++) if (D.paths[i].id === id) return D.paths[i];
    return null;
  }
  function lessonsOf(sid) { return D.lessons.filter(function (l) { return l.subject === sid; }); }
  function lessonById(id) {
    for (var i = 0; i < D.lessons.length; i++) if (D.lessons[i].id === id) return D.lessons[i];
    return null;
  }
  function sharedIds() { return ['arabic', 'english', 'history']; }
  function myIds() {
    var out = sharedIds().slice();
    if (state.spec) out.push(state.spec);
    return out;
  }
  function mySubjects() { return myIds().map(subj).filter(Boolean); }

  /* ---------- كتالوج المحتوى (manifest): كل المواد، مش ٤ بس ---------- */
  function allIds() {
    var cat = window.TXContent && window.TXContent.catalog;
    if (!cat) return myIds();
    /* مادة بلا أي درس ليه محتوى (ولا حتى «قيد التجهيز») متظهرش في المكتبة خالص —
       رقم المادة لازم يبقى عدد دروس ليها محتوى فعلًا */
    return cat.subjects.filter(function (s) { return (s.lessons || 0) > 0 || (s.pendingCount || 0) > 0; })
      .map(function (s) { return s.code; });
  }
  function allSubjects() { return allIds().map(subj).filter(Boolean); }
  function catSubject(code) { return window.TXContent ? window.TXContent.subjectOf(code) : null; }
  function catCount(code) {
    var s = catSubject(code);
    if (!s) return lessonsOf(code).length;
    return (s.lessons || 0) + ((s.pending || []).length);
  }
  function catReady(code) { var s = catSubject(code); return s ? (s.lessons || 0) : lessonsOf(code).length; }
  function catPending(code) { var s = catSubject(code); return s ? (s.pending || []).length : 0; }
  /* الدروس المعلّقة بتتحط في الشجرة من أول لحظة، عشان مكانها ما يتشالش */
  function TX_hydrate(cat) {
    if (!cat) return;
    cat.subjects.forEach(function (s) {
      (s.pending || []).forEach(function (p) {
        if (lessonById(p.id)) return;
        D.lessons.push({ id: p.id, subject: s.code, title: p.title, unit: p.unit || '', term: p.term || 1,
          pending: true, _stub: true, quiz: [] });
      });
    });
  }
  /* فهرس مادة وصل: عناوين الدروس الجاهزة بتتحط كأطر (المحتوى نفسه يتحمّل عند فتح الدرس) */
  function TX_addIndex(code, rows) {
    (rows || []).forEach(function (r) {
      var found = lessonById(r.id);
      if (found) { found.title = r.title; found.unit = r.unit; found.term = r.term; return; }
      var src = r.source || {};
      D.lessons.push({ id: r.id, subject: code, title: r.title, unit: r.unit, term: r.term,
        book: src.book || '', page: src.page || null, ref: src.ref || '',
        mode: r.mode || 'text', pages: r.pageCount || 0,
        quizN: r.quiz, audioSteps: r.audioSteps, bytes: r.bytes, source: src, pending: false, _stub: true, quiz: [] });
    });
  }
  window.TX_hydrate = TX_hydrate;
  window.TX_addIndex = TX_addIndex;
  window.TX_catCount = catCount;
  window.TX_catReady = catReady;
  window.TX_catPending = catPending;
  window.TX_allIds = allIds;
  function lessonMinutes(l) {
    /* مدة الشرح من النص نفسه: عدد الكلمات ÷ سرعة قراءة معقولة (١٣٠ كلمة/دقيقة).
       مش من عدد أسئلة الكويز — ١٧٥ سؤال مش معناها ١٧٥ دقيقة مذاكرة. */
    if (!l) return 1;
    var words = 0;
    (l.sections || []).forEach(function (s2) {
      (s2.p || []).forEach(function (p) { words += String(p).split(/\s+/).filter(Boolean).length; });
    });
    /* الشرح المتحقق بيدخل في الحساب كمان — درس بنك مالهوش نص خام بس عنده شرح كامل */
    (l.explanations || []).forEach(function (e) { if (e && e.text) words += String(e.text).split(/\s+/).filter(Boolean).length; });
    if (!words) {
      var pg = (l.source && l.source.pages && l.source.pages.length) || (Array.isArray(l.pages) ? l.pages.length : 0);
      return pg ? Math.max(3, Math.min(30, Math.round(pg * 2))) : 1;
    }
    return Math.max(3, Math.min(45, Math.round(words / 130)));
  }
  function dayKey(ts) {
    var d = new Date(ts || Date.now());
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function markDay() {
    var k = dayKey();
    if (state.days.indexOf(k) < 0) { state.days.push(k); if (state.days.length > 400) state.days = state.days.slice(-400); }
  }
  function streak() {
    if (!state.days.length) return 0;
    var set = {};
    state.days.forEach(function (d) { set[d] = 1; });
    var n = 0, t = Date.now();
    for (var i = 0; i < 400; i++) {
      var k = dayKey(t - i * 864e5);
      if (set[k]) n++;
      else if (i === 0) continue;
      else break;
    }
    return n;
  }
  function hasAudio(lid) {
    if (window.TX_AUDIO && window.TX_AUDIO[lid] && Object.keys(window.TX_AUDIO[lid]).length) return true;
    return !!(window.TX_DUR && window.TX_DUR[lid] && Object.keys(window.TX_DUR[lid]).length);
  }
  function attemptsOf(lid) {
    var p = state.progress[lid];
    if (!p) return [];
    if (Array.isArray(p.attempts)) return p.attempts;
    if (p.done && typeof p.score === 'number') {
      return [{ score: p.score, total: p.total || 1, answered: p.total || 1, at: p.at || Date.now() }];
    }
    return [];
  }
  function lastAttempt(lid) {
    var a = attemptsOf(lid);
    return a.length ? a[a.length - 1] : null;
  }
  function isDone(lid) { return attemptsOf(lid).length > 0; }
  function doneCount(sid) {
    return lessonsOf(sid).filter(function (l) { return isDone(l.id); }).length;
  }
  function avgOf(sid) {
    var ls = lessonsOf(sid), sum = 0, n = 0;
    ls.forEach(function (l) {
      var a = lastAttempt(l.id);
      if (a) { sum += pct(a.score, a.total); n++; }
    });
    return n ? Math.round(sum / n) : 0;
  }
  function totalDone() {
    return D.lessons.filter(function (l) { return isDone(l.id) && allIds().indexOf(l.subject) >= 0; }).length;
  }
  function totalLessons() {
    return allIds().reduce(function (a, id) { return a + catCount(id); }, 0);
  }
  function overallPct() {
    var ls = 0, done = 0;
    allIds().forEach(function (sid) {
      ls += catCount(sid);
      D.lessons.forEach(function (l) { if (l.subject === sid && isDone(l.id)) done++; });
    });
    return pct(done, ls);
  }

  /* ---------------- الراوتر ---------------- */
  var route = { name: '', a: '', b: '' };
  function parse() {
    var raw = (location.hash || '').replace(/^#\/?/, '');
    var parts = raw.split('/').filter(Boolean);
    route = { name: parts[0] || '', a: parts[1] ? decodeURIComponent(parts[1]) : '', b: parts[2] || '' };
  }
  function cleanHash(hash) {
    var x = String(hash || '').replace(/^#/, '');
    if (x.charAt(0) !== '/') x = '/' + x;
    return x;
  }
  function go(hash) {
    var x = cleanHash(hash);
    if (('#' + x) === location.hash) { render(); return; }
    location.hash = x;
  }
  function replaceTo(hash) {
    var x = cleanHash(hash);
    if (('#' + x) === location.hash) { render(); return; }
    location.replace('#' + x);
  }
  function render() {
    parse();
    var n = route.name;
    if (!state.name) {
      if (n !== 'start') return replaceTo('#/start');
      return screenStart();
    }
    if (n === '' || n === 'start') return replaceTo('#/home');
    if (!state.path) {
      if (n !== 'path') return replaceTo('#/path');
      return screenPath();
    }
    /* التخصص الناقص بيمنع الخروج من شاشة المواد في الإعداد الأول بس.
       بعد ما المستخدم يخلص إعداد، تغيير المسار بيمسح التخصص وميصحّش يقفل عليه التطبيق. */
    if (!state.spec && !state.onboarded) {
      if (n !== 'subjects') return replaceTo('#/subjects');
      return screenSubjects();
    }
    switch (n) {
      case 'home': return screenHome();
      case 'library': return screenLibrary();
      case 'tests': return screenTests();
      case 'more': return screenMore();
      case 'my': return screenLibrary();
      case 'path': return screenPath();
      case 'subjects': return screenSubjects();
      case 'subject': return screenSubject(route.a);
      case 'lesson': return screenLesson(route.a, route.b);
      /* #/quiz/<lesson> كان مسار ميت: الدالة مش موجودة والراوت بيرمي ReferenceError.
         بنحوّله لكويز الدرس الحقيقي بدل ما الشاشة تفضل على اللي قبلها. */
      case 'quiz': return go('#/lesson/' + route.a + '/quiz');
      case 'exam': return screenExam(route.a);
      case 'qbank': return screenQuizBank(route.a, route.b);
      case 'progress': return screenProgress();
      case 'cert': return screenCert(route.a);
      case 'account': return screenAccount();
      default: return screenNotFound(route.name);
    }
  }

  /* صفحة مش موجودة: بدل الرجوع للرئيسية في سكوت */
  function screenNotFound(name) {
    setScreen('<div class="screen">' + topbar('الصفحة مش موجودة') +
      '<div class="pad"><div class="empty" style="margin-top:26px"><span class="em-i">' + icon('question') + '</span>' +
      '<b>مش لاقيين الصفحة دي</b>اللينك اللي فتحته مش موجود في التطبيق' +
      (name ? ' («' + h(String(name)) + '»)' : '') +
      '. تقدر ترجع للرئيسية وتكمل من هناك — كل حاجة تانية زي ما هي.</div>' +
      '<div style="margin-top:16px"><button type="button" class="btn primary block" data-go="#/home">الرئيسية</button></div></div>' +
      '<div class="gap-8"></div></div>', { active: 'home', screen: 'notfound' });
  }

  /* ---------------- الهيكل ---------------- */
  var current = '';
  function setScreen(html, opts) {
    opts = opts || {};
    pauseSession();
    clearTimer();
    current = opts.screen || route.name;
    app.innerHTML = '<div class="app' + (opts.nav === false ? '' : ' has-nav') + '">' + html + (opts.nav === false ? '' : navBar(opts.active || current)) + '</div>';
    if (!opts.keepScroll) window.scrollTo(0, 0);
    if (opts.after) opts.after();
    bindGo();
    fitTopbar();
    if (!storageOK) {
      var b = document.getElementById('storageBanner');
      if (b) b.hidden = false;
    }
  }
  /* عنوان الهيدر: سطرين كحد أقصى، ولو لسه طويل نقصّره بالكلمة من غير «...».
     الاسم الكامل بيفضل في قائمة الدروس. */
  function fitTopbar() {
    var el = app.querySelector('.topbar h1');
    if (!el) return;
    var sub = el.querySelector('.sub');
    var full = el.getAttribute('data-full');
    if (!full) { full = el.textContent; el.setAttribute('data-full', full); }
    var name = full;
    if (sub) name = full.slice(0, full.length - sub.textContent.length).trim();
    var ws = name.split(/\s+/).filter(Boolean), guard = 0;
    var lh = parseFloat(getComputedStyle(el).lineHeight) || 22;
    var max = lh * 3 + 2;
    var apply = function (txt) {
      el.innerHTML = h(txt) + (sub ? '<span class="sub">' + h(sub.textContent) + '</span>' : '');
    };
    el.style.webkitLineClamp = 'unset';
    apply(name);
    while (el.scrollHeight > max && ws.length > 2 && guard++ < 24) {
      ws.pop();
      apply(ws.join(' '));
    }
    el.style.webkitLineClamp = '';
  }

  function navBar(active) {
    var items = [
      { id: 'home', label: 'الرئيسية', ico: 'home', hash: '#/home' },
      { id: 'library', label: 'المكتبة', ico: 'library', hash: '#/library' },
      { id: 'tests', label: 'الاختبارات', ico: 'tests', hash: '#/tests' },
      { id: 'account', label: 'حسابي', ico: 'user', hash: '#/account' },
      { id: 'more', label: 'المزيد', ico: 'more', hash: '#/more' }
    ];
    return '<nav class="nav" aria-label="التنقل">' + items.map(function (i) {
      return '<button type="button" data-go="' + i.hash + '" class="' + (active === i.id ? 'on' : '') + '"' + (active === i.id ? ' aria-current="page"' : '') + '>' +
        icon(i.ico) + '<span>' + i.label + '</span></button>';
    }).join('') + '</nav>';
  }
  function topbar(title, opts) {
    opts = opts || {};
    var back = opts.back ? '<button type="button" class="iconbtn" data-go="' + opts.back + '" aria-label="رجوع">' + icon('right') + '</button>' : '';
    var right = opts.right || '';
    return '<div class="topbar">' + back +
      '<h1>' + h(title) + (opts.sub ? '<span class="sub">' + h(opts.sub) + '</span>' : '') + '</h1>' + right + '</div>';
  }
  function storageBanner() {
    return '<div class="banner" id="storageBanner"' + (storageOK ? ' hidden' : '') + '>' + icon('alert') +
      '<span>المتصفح مقفول على الحفظ في الجهاز ده، فتقدّمك هيتمسح أول ما تقفل الصفحة.</span></div>';
  }
  function bindGo() {
    Array.prototype.forEach.call(app.querySelectorAll('[data-go]'), function (b) {
      b.onclick = function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault();
        go(b.getAttribute('data-go'));
      };
    });
  }

  /* ---------------- التنبيه والطبقات ---------------- */
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.hidden = true; }, 1200);
  }
  function closeSheet() { sheetHost.hidden = true; sheetHost.innerHTML = ''; }
  function sheet(html) {
    sheetHost.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    sheetHost.hidden = false;
    sheetHost.onclick = function (e) { if (e.target === sheetHost) closeSheet(); };
    Array.prototype.forEach.call(sheetHost.querySelectorAll('[data-close]'), function (b) {
      b.onclick = closeSheet;
    });
    return sheetHost;
  }
  function confirmSheet(o) {
    sheet('<h3>' + h(o.title) + '</h3><p>' + h(o.body) + '</p><div class="acts">' +
      '<button type="button" class="btn ' + (o.danger ? 'danger' : 'primary') + '" id="cfYes">' + h(o.yes) + '</button>' +
      '<button type="button" class="btn ghost" data-close>إلغاء</button></div>');
    document.getElementById('cfYes').onclick = function () { closeSheet(); o.onYes(); };
  }

  /* ---------------- المؤقت ---------------- */
  var timer = null;
  function clearTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function fmtClock(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(s / 60), r = s % 60;
    return arNum(m) + ':' + arNum(('0' + r).slice(-2));
  }
  function startTimer(sess, elId, onEnd) {
    clearTimer();
    function tick() {
      var el = document.getElementById(elId);
      var left = sess.deadline - Date.now();
      if (el) {
        el.innerHTML = icon('clock') + '<span>' + fmtClock(left) + '</span>';
        el.className = 'timer' + (left <= 30000 ? ' crit' : left <= 90000 ? ' warn' : '');
      }
      if (left <= 0) { clearTimer(); onEnd(); }
    }
    tick();
    timer = setInterval(tick, 500);
  }

  window.addEventListener('hashchange', render);
  window.addEventListener('beforeunload', function (e) {
    if (state.session && !state.session.submitted) { e.preventDefault(); e.returnValue = ''; return ''; }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !sheetHost.hidden) closeSheet();
  });

  /* الشاشات بتتعرّف في الملفات اللي بعدها كتعريفات دالة عادية */
