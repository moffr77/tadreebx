/* ============================================================
   طبقة المحتوى — manifest + فهرس مادة + ملف درس + امتحانات
   مفيش أي محتوى مضمّن في التطبيق: كل حاجة بتتحمّل عند الطلب وبتتخزن في IndexedDB.
   ============================================================ */
(function () {
  'use strict';

  var DB = 'tx.content', STORE = 'files', BASE = 'data/';
  /* المحتوى بعيد على GitHub Pages: إعداد واحد في مكان واحد (build.mjs بيحقنه).
     المحلي الأول (لو الملف موجود جوّه التطبيق)، وبعده نفس المسار على الـbase. */
  var CONTENT_BASE = String(window.TX_CONTENT_BASE || '').replace(/\/?$/, '/');
  function urlsFor(rel) {
    var u = [BASE + rel];
    if (CONTENT_BASE) u.push(CONTENT_BASE + BASE + rel);
    return u;
  }
  var TX = {
    ready: false, manifest: null, catalog: null, error: null,
    _index: {}, _lessons: {}, _exams: {}, bytes: 0, timings: {}
  };

  /* ---------- IndexedDB ---------- */
  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function cacheGet(k) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var q = db.transaction(STORE, 'readonly').objectStore(STORE).get(k);
        q.onsuccess = function () { res(q.result || null); };
        q.onerror = function () { res(null); };
      });
    }).catch(function () { return null; });
  }
  function cachePut(k, v) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(v, k);
        tx.oncomplete = res; tx.onerror = res;
      });
    }).catch(function () {});
  }
  function blobGet(k) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var q = db.transaction(STORE, 'readonly').objectStore(STORE).get('blob:' + k);
        q.onsuccess = function () { res(q.result || null); };
        q.onerror = function () { res(null); };
      });
    }).catch(function () { return null; });
  }
  function blobPut(k, b) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(b, 'blob:' + k);
        tx.oncomplete = res; tx.onerror = res;
      });
    }).catch(function () {});
  }
  function cacheClear() {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).clear(); tx.oncomplete = res; tx.onerror = res;
      });
    }).catch(function () {});
  }

  /* ---------- fetch مع كاش ---------- */
  function fetchNoStore(path) {
    var u = urlsFor(path);
    var tryGet = function (k) {
      return fetch(u[k], { cache: 'no-store' }).then(function (r) {
        if (r.ok) return r;
        if (k + 1 < u.length) return tryGet(k + 1);
        throw new Error('HTTP ' + r.status + ' — ' + path);
      }, function (e) {
        if (k + 1 < u.length) return tryGet(k + 1);
        throw e;
      });
    };
    return tryGet(0).then(function (r) { return r.text(); }).then(function (txt) { return JSON.parse(txt); });
  }


  function get(path) {
    var t0 = (window.performance || Date).now();
    /* المانيفست بيتجاب من الشبكة دايمًا: لو الإصدار اتغيّر بنمسح الكاش كله
       عشان الدروس الجديدة تبان بدل ما التطبيق يفضل على نسخة قديمة للأبد */
    if (path === 'manifest.json') {
      return fetchNoStore(path).then(function (data) {
        return cacheGet(path).then(function (old) {
          var changed = old && data && old.generatedAt && data.generatedAt && old.generatedAt !== data.generatedAt;
          var flush = changed ? cacheClear() : Promise.resolve();
          return flush.then(function () { cachePut(path, data); return data; });
        });
      });
    }
    return cacheGet(path).then(function (hit) {
      if (hit) { TX.timings[path + ':cache'] = Math.round((window.performance || Date).now() - t0); return hit; }
      var u = urlsFor(path);
      var tryGet = function (k) {
        return fetch(u[k], { cache: 'no-store' }).then(function (r) {
          if (r.ok) return r;
          if (k + 1 < u.length) return tryGet(k + 1);
          throw new Error('HTTP ' + r.status + ' — ' + path);
        }, function (e) {
          if (k + 1 < u.length) return tryGet(k + 1);
          throw e;
        });
      };
      return tryGet(0).then(function (r) {
        return r.text().then(function (txt) {
          var data = JSON.parse(txt);
          TX.bytes += txt.length;
          TX.timings[path] = { ms: Math.round((window.performance || Date).now() - t0), bytes: txt.length };
          cachePut(path, data);
          return data;
        });
      });
    });
  }

  /* ---------- التهيئة: manifest -> شجرة المواد والترمات ---------- */
  TX.init = function () {
    return get('manifest.json').then(function (m) {
      TX.manifest = m;
      var subjects = m.subjects.map(function (s) {
        var terms = (s.terms || []).map(function (t) {
          return { term: t.term, total: t.total, verified: t.verified, pending: t.pending, units: t.units || [] };
        });
        return { code: s.code, name: s.name, file: s.file, examFile: s.examFile,
                 idPrefixes: s.idPrefixes || [],
                 lessons: s.lessons, pending: s.pending || [], terms: terms,
                 indexBytes: s.indexBytes, avgLessonBytes: s.avgLessonBytes };
      });
      TX.catalog = { subjects: subjects, counts: m.counts };
      TX.ready = true;
      return TX.catalog;
    }).catch(function (e) {
      TX.error = e;
      throw e;
    });
  };

  TX.subjectOf = function (code) {
    if (!TX.catalog) return null;
    for (var i = 0; i < TX.catalog.subjects.length; i++) if (TX.catalog.subjects[i].code === code) return TX.catalog.subjects[i];
    /* بادئة الـid (chem1-6-1 → chem1) بترجع للمادة بتاعتها */
    for (var j = 0; j < TX.catalog.subjects.length; j++) { var pr = TX.catalog.subjects[j].idPrefixes || []; if (pr.indexOf(code) >= 0) return TX.catalog.subjects[j]; }
    return null;
  };

  /* فهرس المادة: عناوين الدروس + الترم + الوحدة + حالة التجهيز */
  TX.index = function (code) {
    if (TX._index[code]) return Promise.resolve(TX._index[code]);
    var s = TX.subjectOf(code);
    if (!s) return Promise.reject(new Error('مادة غير معروفة: ' + code));
    return get(s.file).then(function (data) {
      var unitCount = {};
      var rows = data.lessons.map(function (l) {
        var unit = l.unit || '';
        unitCount[unit] = (unitCount[unit] || 0) + 1;
        var raw = String(l.title || '').trim();
        /* عنوان الدرس ما يكونش مدى صفحات — يتحوّل لـ«الوحدة ١ · الدرس ٣» */
        var isRange = /^(صفحات|درس)?\s*\d+\s*[-–]\s*\d+$/.test(raw) || /^صفحات\s/.test(raw) || !raw;
        var unitNo = (unit.match(/\d+/) || [])[0];
        var title = isRange
          ? ('الوحدة ' + (unitNo || '') + ' · الدرس ' + unitCount[unit]).replace('الوحدة  · ', '')
          : raw;
        return { id: l.id, title: txFixDigits(title), rawTitle: raw, pages: (l.pageList && l.pageList.length) ? l.pageList : (isRange ? raw : ''),
                 unit: txFixDigits(unit), term: l.term, quiz: l.quiz,
                 mode: l.mode || 'text', pageCount: l.pages || 0,
                 audioSteps: l.audioSteps, source: l.source, bytes: l.bytes, pending: false };
      });
      (s.pending || []).forEach(function (p) {
        var raw = String(p.title || '').trim();
        var isRange = /^(صفحات|درس)?\s*\d+\s*[-–]\s*\d+$/.test(raw) || /^صفحات\s/.test(raw) || !raw;
        var unit = p.unit || '';
        unitCount[unit] = (unitCount[unit] || 0) + 1;
        var unitNo = (unit.match(/\d+/) || [])[0];
        rows.push({ id: p.id, title: txFixDigits(isRange ? ('الوحدة ' + (unitNo || '') + ' · الدرس ' + unitCount[unit]).replace('الوحدة  · ', '') : raw),
                    rawTitle: raw, pages: isRange ? raw : '', unit: txFixDigits(unit), term: p.term || 1, quiz: 0,
                    audioSteps: 0, source: null, bytes: 0, pending: true, reason: p.reason });
      });
      /* ترتيب طبيعي: ‎1-2 قبل ‎1-10 (الترتيب الأبجدي كان بيحط ١٠ قبل ٢ ويبعتر ترتيب الدروس) */
      var natKey = function (id) { return String(id).split('-').map(function (x) { return /^\d+$/.test(x) ? ('000000' + x).slice(-6) : x; }).join('-'); };
      rows.sort(function (a, b) { var x = natKey(a.id), y = natKey(b.id); return x < y ? -1 : x > y ? 1 : 0; });
      var out = { code: code, name: data.name || s.name, lessons: rows };
      TX._index[code] = out;
      return out;
    });
  };


  /* فلتر جودة كويز الدرس — نفس شروط verify.mjs في خط الإنتاج:
     ٤ اختيارات، إجابة موجودة، مقطع بصفحة من الكتاب (غير الدروس المؤلَّفة)،
     ومفيش اختيارات مكررة ولا اختيار فاضي. اللي يرسب بيتشال من العرض بس. */
  var QUIZ_DROP = { opt4: 0, answer: 0, chunk: 0, dup: 0, empty: 0, total: 0, kept: 0 };
  function qbKeep(l) {
    var src = (l.quiz || []), out = [];
    src.forEach(function (q) {
      QUIZ_DROP.total++;
      var opts = (q.options || []).map(function (x) { return String(x == null ? '' : x).trim(); });
      if (opts.length !== 4) { QUIZ_DROP.opt4++; return; }
      if (q.a == null || q.a === '' || q.a < 0 || q.a > 3) { QUIZ_DROP.answer++; return; }
      if (!l.authored && !q.verified && !((q.chunk || {}).page)) { QUIZ_DROP.chunk++; return; }
      if (opts.some(function (x) { return !x; })) { QUIZ_DROP.empty++; return; }
      if (new Set(opts).size !== opts.length) { QUIZ_DROP.dup++; return; }
      if (!String(q.q || '').trim()) { QUIZ_DROP.empty++; return; }
      QUIZ_DROP.kept++; out.push(q);
    });
    return out;
  }
  window.TX_QUIZ_DROP = QUIZ_DROP;

  /* ملف درس واحد -> الشكل اللي التطبيق بيرسمه */
  TX.lesson = function (id, code) {
    if (TX._lessons[id]) return Promise.resolve(TX._lessons[id]);
    return get('lesson-' + id + '.json').then(function (l) {
      var lesson = {
        id: l.id, subject: l.subject || code, title: txFixDigits(l.title), unit: txFixDigits(l.unit), term: l.term,
        mode: l.mode || 'text',
        book: txFixDigits((l.source || {}).book || ''), ref: txFixDigits((l.source || {}).ref || ''),
        page: (l.source || {}).page || null,
        pages: (l.source && l.source.pages) || [],
        source: 'book',
        intro: '',
        sections: (l.text || []).map(function (s) {
          var isAr = function (x) { return /[\u0621-\u064A]/.test(x); };
          return { h: isAr(s.h || '') ? txFixDigits(s.h || '') : (s.h || ''),
                   p: (s.p || []).map(function (x) { return isAr(x) ? txFixDigits(x) : x; }), q: s.q || '' };
        }),
        textQuality: l.textQuality || 'ok',
        textMode: l.textMode || 'text',
        textRatio: (typeof l.textRatio === 'number' ? l.textRatio : 0),
        board: l.board || null,
        quiz: qbKeep(l).map(function (q) { return { q: txFixDigits(q.q), options: (q.options || []).map(function (x) { return txFixDigits(x); }), a: q.a, why: txFixDigits(q.why || ''), chunk: q.chunk }; }),
        asks: qbKeep(l).slice(0, 3).map(function (q) { return q.q; }),
        explanations: (l.explanations || []).filter(function (e) { return e && String(e.text || '').trim(); })
          .map(function (e) {
            var isAr = function (x) { return /[\u0621-\u064A]/.test(x); };
            var t = String(e.text), q = String(e.quote || '');
            return { kind: e.kind || '', text: isAr(t) ? txFixDigits(t) : t, page: e.page == null ? null : e.page, quote: isAr(q) ? txFixDigits(q) : q };
          })
      };
      /* البنك الجديد: أسئلة الدرس بتتجمّع من emtehen2 (المربوطة بالدرس) — نفس شاشة الكويز */
      return TX.term2(lesson.subject).then(function (emb) {
        if (emb && emb.groups) emb.groups.forEach(function (g) {
          if (g.appLesson !== id) return;
          (g.q || []).forEach(function (q) {
            lesson.quiz.push({ q: txFixDigits(q[1]), options: (q[2] || []).map(function (x) { return txFixDigits(x); }),
                               a: q[3], why: txFixDigits(q[5] || ''), chunk: '' });
          });
        });
        TX._lessons[id] = lesson;
        return lesson;
      }).catch(function () { TX._lessons[id] = lesson; return lesson; });
    });
  };

  /* صورة صفحة كتاب: من الكاش أو من الشبكة، وترجع objectURL */
  TX._blobUrls = {};
  /* ملف بعيد (أو محلي لو موجود): بيرجع Blob */
  function fetchBlob(src) {
    var urls = urlsFor(src);
    var tryNext = function (k) {
      return fetch(urls[k], { cache: 'force-cache' }).then(function (r) {
        if (r.ok) return r.blob();
        if (k + 1 < urls.length) return tryNext(k + 1);
        throw new Error('صورة ' + r.status);
      }, function (e) {
        if (k + 1 < urls.length) return tryNext(k + 1);
        throw e;
      });
    };
    return tryNext(0);
  }
  /* ملف في الكاش خلاص؟ لو لا، ننزّله ونخزنه (من غير objectURL — التنزيل مش للعرض) */
  function ensureBlob(src) {
    return blobGet(src).then(function (b) {
      if (b) return true;
      return fetchBlob(src).then(function (bb) { blobPut(src, bb); TX.bytes += bb.size; return true; });
    });
  }
  TX.pageBlob = function (src) {
    if (TX._blobUrls[src]) return Promise.resolve(TX._blobUrls[src]);
    return blobGet(src).then(function (b) {
      if (b) { TX._blobUrls[src] = URL.createObjectURL(b); return TX._blobUrls[src]; }
      return fetchBlob(src).then(function (b) {
        blobPut(src, b);
        TX.bytes += b.size;
        TX._blobUrls[src] = URL.createObjectURL(b);
        return TX._blobUrls[src];
      });
    });
  };

  /* بنك أسئلة كتب الوزارة: ملف واحد، بيتكاش زي أي محتوى، وبيشتغل من غير نت */
  TX.quizBank = function () {
    if (window.HIDDEN && HIDDEN.quizbank) return Promise.resolve({ lessons: {} });
    if (TX._qbank) return Promise.resolve(TX._qbank);
    return get('quizbank.json').then(function (b) { TX._qbank = b; return b; });
  };

  /* البنك الجديد (الترم التاني): مسار وفلاج مستقلين عن أي بنك قديم */
  TX.term2 = function (code) {
    if (window.HIDDEN && HIDDEN.emtehen2) return Promise.resolve(null);
    TX._t2 = TX._t2 || {};
    if (Object.prototype.hasOwnProperty.call(TX._t2, code)) return Promise.resolve(TX._t2[code]);
    return get('term2/' + code + '.json').then(function (d) { TX._t2[code] = d; return d; })
      .catch(function () { TX._t2[code] = null; return null; });
  };

  /* بنك «امتحن نفسك» (القديم): ملف لكل مادة. مادة مالهاش ملف بترجع null — مش خطأ. */
  TX.emtehen = function (code) {
    if (window.HIDDEN && HIDDEN.emtehen) return Promise.resolve(null);
    TX._emb = TX._emb || {};
    if (Object.prototype.hasOwnProperty.call(TX._emb, code)) return Promise.resolve(TX._emb[code]);
    return get('emtehen/' + code + '.json').then(function (d) { TX._emb[code] = d; return d; })
      .catch(function () { TX._emb[code] = null; return null; });
  };

  TX.exams = function (code) {
    if (window.HIDDEN && HIDDEN.exams) return Promise.resolve(null);
    if (TX._exams[code]) return Promise.resolve(TX._exams[code]);
    var s = TX.subjectOf(code);
    if (!s) return Promise.reject(new Error('مادة غير معروفة'));
    return get(s.examFile).then(function (e) { TX._exams[code] = e; return e; });
  };

  /* ---------- الأوفلاين والمساحة ---------- */
  TX.storage = function () {
    if (!navigator.storage || !navigator.storage.estimate) return Promise.resolve(null);
    return navigator.storage.estimate().then(function (e) {
      return { usageMB: +(e.usage / 1048576).toFixed(2), quotaMB: Math.round(e.quota / 1048576) };
    });
  };
  TX.clear = function () { return cacheClear().then(function () { TX._index = {}; TX._lessons = {}; TX._exams = {}; TX.bytes = 0; }); };
  /* كل ملفات صور درس واحد: النسخة الخفيفة + الأصلية (نفس مفاتيح الكاش اللي 35-pages بيستخدمها) */
  function pageFilesOf(l) {
    var pages = (Array.isArray(l.pages) ? l.pages : ((l.source && Array.isArray(l.source.pages)) ? l.source.pages : []));
    var out = [];
    pages.forEach(function (p) {
      var f = p.file || (p.n + '.jpg');
      var lo = /\.webp$/i.test(f) ? f.replace(/\.webp$/i, '_lo.webp') : f.replace(/\.jpg$/i, '_lo.jpg');
      out.push('pages/' + l.id + '/' + lo);
      if (f !== lo) out.push('pages/' + l.id + '/' + f);
    });
    return out;
  }

  TX.downloadSubject = function (code, onProgress) {
    /* بنك الأسئلة جزء من المادة: يتنزّل معاها ويتكاش، عشان يحل من غير نت */
    var bankP = get('quizbank.json').catch(function () { return null; });
    var embP = TX.term2(code).catch(function () { return null; });
    return Promise.all([bankP, embP]).then(function () {
    return TX.index(code).then(function (idx) {
      var ls = idx.lessons.filter(function (l) { return !l.pending; });
      return Promise.all(ls.map(function (l) { return TX.lesson(l.id, code).catch(function () { return null; }); })).then(function (fulls) {
        var jobs = [], seen = {};
        fulls.forEach(function (l) {
          if (!l) return;
          pageFilesOf(l).forEach(function (s) { if (!seen[s]) { seen[s] = 1; jobs.push(s); } });
        });
        var total = jobs.length, done = 0, failed = 0, i = 0, active = 0;
        if (onProgress) onProgress(0, total);
        return new Promise(function (resolve, reject) {
          function next() {
            if (i >= jobs.length && active === 0) {
              if (failed) return reject(new Error('فشل ' + failed + ' من ' + total + ' ملف — كمّل بعدين'));
              return cachePut('subjectdone:' + code, { files: total, at: Date.now() }).then(function () {
                resolve({ files: total, failed: 0 });
              });
            }
            while (active < 4 && i < jobs.length) {
              (function (src) {
                active++;
                ensureBlob(src).then(function () { done++; }, function () { failed++; }).then(function () {
                  active--;
                  if (onProgress) onProgress(done + failed, total);
                  next();
                });
              })(jobs[i++]);
            }
          }
          next();
        });
      });
    });
    });
  };
  /* المادة متنزّلة بالكامل؟ (علامة بتتكتب بعد نجاح كل الملفات) */
  TX.subjectCached = function (code) {
    return cacheGet('subjectdone:' + code).then(function (m) { return m || null; });
  };

  window.TXContent = TX;
})();

/* كل الأرقام اللي بتتعرض تبقى عربية-هندية. الرقم الجوه كلمة لاتينية (HTML5) بيسيب زي ما هو */
function txArDigits(str) {
  return String(str).replace(/[0-9]+/g, function (run, off, all) {
    var before = all[off - 1] || '', after = all[off + run.length] || '';
    if (/[A-Za-z_]/.test(before) || /[A-Za-z_]/.test(after)) return run; /* x_2 و H_2O: الشرطة السفلية جزء من الاسم اللاتيني، الأرقام تفضل لاتينية */
    return run.replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
  });
}
var TX_KEEP_KEYS = { id: 1, lessonId: 1, lesson_id: 1, code: 1, qid: 1, src: 1, file: 1, chunk: 1, n: 1, page: 1, pageEnd: 1, bytes: 1, term: 1, quiz: 1, audioSteps: 1, pages: 1, subject: 1, unit_no: 1 };
function txFixDigits(v, key) {
  if (v == null) return v;
  if (typeof v === 'string') return (key && TX_KEEP_KEYS[key]) ? v : txArDigits(v);
  if (Array.isArray(v)) return v.map(function (x) { return txFixDigits(x, key); });
  if (typeof v === 'object') {
    var o = {};
    for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) o[k] = txFixDigits(v[k], k);
    return o;
  }
  return v;
}
window.TX_AR_DIGITS = txArDigits;
window.TX_FIX_DIGITS = txFixDigits;
