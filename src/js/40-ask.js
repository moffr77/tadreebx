/* ============================================================
   اسأل: استرجاع من نص الدرس (بدون تخمين)
   ============================================================ */
var AR_STOP = ('من في علي على عن الي إلى ال و يا ما هو هي ان أن إن اللي ده دي ازاي إزاي ايه إيه كام لماذا ليه هل مع او أو ثم قد كان كانت يكون بتكون بي بين كل بعض لكن ولا لو عند عندي يعني اشرح قولي قوللى ازاى نفس كده برضه تاني تاني ازاى ممكن اقدر أقدر عايز عاوز').split(/\s+/);
var SYN = {
  'زود': 'زيد', 'زياده': 'زيد', 'بيزيد': 'زيد', 'تزيد': 'زيد', 'يزيد': 'زيد',
  'نقص': 'قل', 'يقل': 'قل', 'تقل': 'قل', 'بيقل': 'قل',
  'احسب': 'حساب', 'بحسب': 'حساب', 'نحسب': 'حساب', 'معادله': 'قانون',
  'قاعده': 'قانون', 'سبب': 'ليه', 'اسباب': 'ليه', 'تعريف': 'معني', 'معني': 'تعريف',
  'فرق': 'اختلاف', 'الفرق': 'اختلاف', 'نتيجه': 'ناتج', 'مثال': 'مثال'
};
function norm(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064Aa-zA-Z0-9٠-٩]+/g, ' ')
    .toLowerCase().trim();
}
function stem(w) {
  var x = w.replace(/^(وال|بال|كال|فال|ال|لل)/, '');
  if (x.length >= 4) x = x.replace(/^(ا|و)/, '');
  x = x.replace(/(ها|هم|هما|كم|نا|ات|ين|ون|يه|ي)$/, '');
  if (x.length > 2) x = x.replace(/ه$/, '');
  return x.length > 1 ? x : w;
}
function tokens(s) {
  var out = [], seen = {};
  norm(s).split(/\s+/).forEach(function (t) {
    if (t.length < 2 || AR_STOP.indexOf(t) >= 0) return;
    var st = stem(t);
    if (SYN[st]) st = SYN[st];
    if (st.length < 2 || seen[st]) return;
    seen[st] = 1; out.push(st);
  });
  return out;
}
function grams(s) {
  var n = norm(s).replace(/\s+/g, ' '), g = {};
  for (var i = 0; i < n.length - 2; i++) g[n.substr(i, 3)] = 1;
  return g;
}
function gramSim(a, b) {
  var keys = Object.keys(a), hit = 0;
  if (!keys.length) return 0;
  for (var i = 0; i < keys.length; i++) if (b[keys[i]]) hit++;
  return hit / keys.length;
}
var idxCache = {};
function indexOfLesson(l) {
  if (idxCache[l.id]) return idxCache[l.id];
  var ps = [{ t: l.intro, src: 'مقدمة الدرس' }];
  (l.sections || []).forEach(function (sec) {
    (sec.p || []).forEach(function (p) {
      String(p).split(/(?<=[.؟!])\s+/).forEach(function (sent) {
        if (sent.trim()) ps.push({ t: sent.trim(), src: sec.h });
      });
    });
  });
  ((l.board && l.board.steps) || []).forEach(function (st) {
    if (st.say) ps.push({ t: st.say, src: 'الخطوة ' + arNum(st.n) + ' في السبورة' });
  });
  (l.quiz || []).forEach(function (q, i) {
    ps.push({ t: q.why, src: 'تفسير سؤال ' + arNum(i + 1) });
  });
  ps.forEach(function (p) { p.toks = tokens(p.t); p.g = grams(p.t); });
  var df = {};
  ps.forEach(function (p) { p.toks.forEach(function (t) { df[t] = (df[t] || 0) + 1; }); });
  idxCache[l.id] = { ps: ps, df: df, n: ps.length };
  return idxCache[l.id];
}
function askLesson(l, query) {
  var idx = indexOfLesson(l);
  var qt = tokens(query);
  if (!qt.length) return { ok: false };
  var qg = grams(query);
  var best = null;
  idx.ps.forEach(function (p) {
    var hits = 0, raw = 0;
    qt.forEach(function (t) {
      if (p.toks.indexOf(t) >= 0) {
        hits++;
        raw += 0.8 + Math.log(1 + idx.n / (1 + (idx.df[t] || 1)));
      }
    });
    var len = Math.max(4, p.toks.length);
    var normScore = raw / Math.sqrt(len);      /* تطبيع بطول المقطع */
    var gs = gramSim(qg, p.g);
    var total = normScore + gs * 1.6;
    if (!best || total > best.total) best = { p: p, total: total, hits: hits, gs: gs, norm: normScore };
  });
  if (!best) return { ok: false };
  var need = qt.length <= 2 ? 1 : 2;
  if (!(best.hits >= need || best.gs >= 0.62)) return { ok: false };
  return { ok: true, text: best.p.t, src: best.p.src, score: best.total };
}
function askAcrossSubject(sid, query, preferId) {
  var ls = lessonsOf(sid);
  var best = null;
  if (preferId) {
    var first = lessonById(preferId);
    if (first) {
      var r0 = askLesson(first, query);
      if (r0.ok) { r0.lid = first.id; r0.title = first.title; r0.same = true; return r0; }
    }
  }
  ls.forEach(function (l) {
    if (l.id === preferId) return;
    var r = askLesson(l, query);
    if (r.ok && (!best || r.score > best.score)) { r.lid = l.id; r.title = l.title; r.same = false; best = r; }
  });
  return best;
}

/* ---------------- الواجهة ---------------- */
function lessonAskHtml(l, s) {
  var hist = state.chats[l.id] || [];
  var scope = state.askScope === 'subject' ? 'subject' : 'lesson';
  var msgs = '<div class="msg bot">اسألني عن أي حاجة في «' + h(l.title) + '»، وأنا أجاوبك من نص الدرس نفسه. لو مش لاقي الإجابة في الدرس هقولك.' +
    '<div class="src">' + icon('book') + 'الدرس الحالي</div></div>' +
    hist.map(function (m) {
      if (m.who === 'me') return '<div class="msg me">' + bx(m.text) + '</div>';
      return '<div class="msg bot">' + bx(m.text) +
        (m.src ? '<div class="src">' + icon('book') + h((m.title ? m.title + ' · ' : '') + m.src) + '</div>' : '') +
        '</div>';
    }).join('');

  return '<div class="teacher"><span class="av">' + ROBOT + '</span>' +
      '<span style="flex:1"><b>المعلم الذكي</b><span>بيجاوب من نص «' + h(l.title) + '» بس</span></span></div>' +
    '<div class="scope">' +
      '<button type="button" class="' + (scope === 'lesson' ? 'on' : '') + '" data-scope="lesson">الدرس ده</button>' +
      '<button type="button" class="' + (scope === 'subject' ? 'on' : '') + '" data-scope="subject">كل ' + h(s.name) + '</button>' +
      (hist.length ? '<button type="button" class="linkbtn" id="askClear" style="margin-inline-start:auto;padding-inline:8px">امسح المحادثة</button>' : '') +
    '</div>' +
    '<div class="chat" id="chatList">' + msgs + '</div>' +
    '<div class="gap-3"></div>' +
    '<div class="sugg" id="sugg">' + (l.asks || []).map(function (q) {
      return '<button type="button" data-ask="' + h(q) + '">' + h(q) + '</button>';
    }).join('') + '</div>' +
    '<div class="chatbar">' +
      '<span class="inp"><input id="askInput" type="text" placeholder="اكتب سؤالك هنا" maxlength="200" autocomplete="off"></span>' +
      '<button type="button" class="send" id="askSend" aria-label="ابعت السؤال">' + icon('send') + '</button>' +
    '</div>';
}

function bindAsk(l) {
  var input = document.getElementById('askInput');
  var list = document.getElementById('chatList');
  if (!input || !list) return;

  function push(who, text, src, title) {
    var d = document.createElement('div');
    d.className = 'msg ' + who;
    d.innerHTML = bx(text) + (src ? '<div class="src">' + icon('book') + h((title ? title + ' · ' : '') + src) + '</div>' : '');
    list.appendChild(d);
    d.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function cite(l2, extra) {
    var src = (l2 && l2.source) || {};
    var b = (l2 && l2.book) ? l2.book : (src.book || '');
    var pg = (l2 && l2.page) ? ('صفحة ' + arNum(l2.page))
      : (src.page ? ('صفحة ' + arNum(src.page)) : ((l2 && l2.ref) ? l2.ref : (src.ref || '')));
    return [b, pg, extra].filter(Boolean).join(' · ');
  }
  function localAnswer(q, scope) {
    var r = scope === 'subject' ? askAcrossSubject(l.subject, q, l.id) : askLesson(l, q);
    if (r && r.ok) {
      var other = r.title && r.title !== l.title ? 'من درس تاني: ' + r.title : '';
      return { ok: true, text: r.text, src: cite(l, r.src), title: other };
    }
    return { ok: false, text: 'السؤال ده **مش موجود** في ' + (scope === 'subject' ? 'دروس المادة' : 'نص الدرس') +
      '، ومش هخمّن. جرّب تسأل عن: ' + (l.asks || []).slice(0, 2).join(' أو ') + '.', src: '', title: '' };
  }
  function send(q) {
    q = String(q || '').trim();
    if (!q) { toast('اكتب سؤالك الأول'); input.focus(); return; }
    input.value = '';
    push('me', q);
    var scope = state.askScope === 'subject' ? 'subject' : 'lesson';
    var offline = (typeof navigator !== 'undefined' && navigator.onLine === false);
    var url = window.TX_ASK_URL || '';

    function finish(r) {
      push('bot', r.text, r.src, r.title);
      if (r.ok) addTestCard(l, q);
      state.chats[l.id] = (state.chats[l.id] || []).concat([
        { who: 'me', text: q },
        { who: 'bot', text: r.text, src: r.src, title: r.title }
      ]).slice(-30);
      save();
      Array.prototype.forEach.call(document.querySelectorAll('#sugg button'), function (b) { b.style.opacity = '.55'; });
    }

    if (offline) {
      finish({ ok: false, src: '', title: '',
        text: 'مفيش نت دلوقتي، فالمساعد مش قادر يدوّر في الكتاب. الشرح والكويز والامتحانات المحمّلة شغالين عادي — جرّب تسأل تاني لما النت يرجع.' });
      return;
    }
    if (!url) { finish(localAnswer(q, scope)); return; }

    /* رسالة انتظار: الطالب مايقفش قدام شاشة ساكتة */
    var pending = document.createElement('div');
    pending.className = 'msg bot';
    pending.setAttribute('data-pending','1');
    pending.innerHTML = '<span style="color:#9fb2d8">بدوّر في الكتاب…</span>';
    list.appendChild(pending);
    var dropPending = function () { if (pending && pending.parentNode) pending.parentNode.removeChild(pending); };
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 12000);

    fetch(url, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ q: q, subject: l.subject, lesson: l.id, term: l.term, app: 'tadreebx/1' }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); }).then(function (j) {
      clearTimeout(timer); dropPending();
      if (!j || j.found === false || typeof j.answer !== 'string' || !j.answer.trim()) {
        finish({ ok: false, src: '', title: '', text: 'مش موجود في كتب الوزارة — مش هخمّن.' });
        return;
      }
      var s = j.source || {};
      var src = [s.book, s.page ? ('صفحة ' + arNum(s.page)) : '', s.chunk ? ('مقطع ' + s.chunk) : ''].filter(Boolean).join(' · ');
      finish({ ok: true, text: j.answer, src: src, title: j.title && j.title !== l.title ? 'من درس تاني: ' + j.title : '' });
    }).catch(function (err) {
      clearTimeout(timer); dropPending();
      var aborted = err && (err.name === 'AbortError');
      var r = localAnswer(q, scope);
      if (aborted) {
        finish({ ok: false, src: '', title: '',
          text: 'المساعد مش بيرد دلوقتي (خد وقت أطول من اللازم). ' + (r && r.text ? 'وده اللي لقيته في الدرس: ' + r.text : 'جرّب تسأل تاني بعد شوية.') });
        return;
      }
      finish(r);
    });
  }
  function addTestCard(l, q) {
    var pool = (l.quiz || []).slice();
    if (!pool.length) return;
    var best = null, bt = 0;
    var qt = tokens(q);
    pool.forEach(function (item) {
      var it = tokens(item.q + ' ' + (item.why || ''));
      var hits = 0;
      qt.forEach(function (t) { if (it.indexOf(t) >= 0) hits++; });
      if (hits > bt) { bt = hits; best = item; }
    });
    var item = best || pool[0];
    var wrap = document.createElement('div');
    wrap.className = 'msg bot';
    wrap.style.maxWidth = '90%';
    wrap.innerHTML = '<div style="font-family:var(--kufi);font-size:11px;color:#93C5FD;margin-bottom:6px">اختبر فهمك</div>' +
      '<div style="font-weight:700;font-size:14px;line-height:1.8">' + bx(item.q) + '</div>' +
      '<div style="margin-top:9px;display:flex;flex-direction:column;gap:6px">' +
      item.options.map(function (o, k) {
        return '<button type="button" class="opt" data-t="' + k + '" style="margin:0;padding:9px 11px;font-size:13.5px">' +
          '<span class="ok">' + icon('check') + '</span><span>' + bx(o) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="tres" style="margin-top:8px;font-size:12.5px;line-height:1.8;color:var(--muted)"></div>';
    list.appendChild(wrap);
    Array.prototype.forEach.call(wrap.querySelectorAll('[data-t]'), function (b) {
      b.onclick = function () {
        var k = +b.getAttribute('data-t');
        Array.prototype.forEach.call(wrap.querySelectorAll('[data-t]'), function (x, xi) {
          x.disabled = true;
          if (xi === item.a) x.classList.add('right');
          else if (xi === k) x.classList.add('wrong');
        });
        var res = wrap.querySelector('.tres');
        res.style.color = k === item.a ? '#4ADE80' : 'var(--red)';
        res.textContent = (k === item.a ? 'صح. ' : 'الإجابة الصح: ' + item.options[item.a] + '. ') + (item.why || '');
        res.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
    });
    wrap.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  document.getElementById('askSend').onclick = function () { send(input.value); };
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); send(input.value); } });
  Array.prototype.forEach.call(app.querySelectorAll('[data-ask]'), function (b) {
    b.onclick = function () { send(b.getAttribute('data-ask')); };
  });
  Array.prototype.forEach.call(app.querySelectorAll('[data-scope]'), function (b) {
    b.onclick = function () { state.askScope = b.getAttribute('data-scope'); save(); render(); };
  });
  var clr = document.getElementById('askClear');
  if (clr) clr.onclick = function () {
    confirmSheet({
      title: 'نمسح المحادثة؟',
      body: 'هيتمسح كلامك وردود المساعد في الدرس ده بس. تقدّمك في الكويز مش هيتأثر.',
      yes: 'امسح',
      danger: true,
      onYes: function () { state.chats[l.id] = []; save(); render(); toast('المحادثة اتمسحت'); }
    });
  };
}
