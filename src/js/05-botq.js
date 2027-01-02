/* ============================================================
   أسئلة الدرس من السيرفر (بدل البنك المدفون)
   الخريطة data/qmap.json: { appLessonId: {bot: <lessonId>, ...} }
   لو الدرس مش في الخريطة أو النت وقع، بنسيب أسئلة الدرس المدفونة زي ما هي.
   ============================================================ */
(function () {
  var BASE = 'https://bacalorya-bot-production.up.railway.app';
  var MAP = null, LOADING = null, CACHE = {};
  function map() {
    if (MAP) return Promise.resolve(MAP);
    if (LOADING) return LOADING;
    LOADING = fetch('./data/qmap.json').then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (j) { MAP = j || {}; return MAP; })
      .catch(function () { MAP = {}; return MAP; });
    return LOADING;
  }
  function apply(l, d) {
    var qs = (d.questions || []).map(function (q) {
      var opts = (q.options || []).slice(0, 4);
      var a = parseInt(q.answer, 10);
      if (opts.length < 2 || isNaN(a) || a < 0 || a >= opts.length) return null;
      var stem = String(q.stem || '').trim();
      if (!stem) return null;
      return { q: stem, options: opts, a: a, why: String(q.explanation || ''), qid: 'bot' + q.id };
    }).filter(Boolean);
    if (qs.length) l.quiz = qs;
    if (!(l.explanations || []).length && (d.explanations || []).length) l.explanations = d.explanations;
    return true;
  }
  window.TX_botFill = function (l) {
    if (!l || !l.id) return Promise.resolve(false);
    if (typeof fetch !== 'function' || !/^https?:$/.test(String(location.protocol || ''))) return Promise.resolve(false);
    return map().then(function (m) {
      var e = m[l.id];
      if (!e) return false;
      var bid = (typeof e === 'object') ? e.bot : e;
      if (!bid) return false;
      if (CACHE[l.id]) return apply(l, CACHE[l.id]);
      return fetch(BASE + '/data/questions/' + bid + '.json')
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { if (!d) return false; CACHE[l.id] = d; return apply(l, d); })
        .catch(function () { return false; });
    });
  };
})();
