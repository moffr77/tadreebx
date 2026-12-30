/* ============================================================
   الشهادة
   ============================================================ */
function hashStr(str) {
  var x = 0;
  for (var i = 0; i < str.length; i++) { x = (x * 31 + str.charCodeAt(i)) | 0; }
  return Math.abs(x);
}
function certCode(sid) {
  var n = hashStr((state.name || '') + '|' + sid + '|' + (state.created || 0)) % 9000 + 1000;
  return 'TX-' + sid.slice(0, 2).toUpperCase() + '-' + n;
}
function certState(sid) {
  var ls = lessonsOf(sid);
  var attempted = ls.filter(function (l) { return isDone(l.id); }).length;
  var avg = avgOf(sid);
  var complete = ls.length > 0 && attempted >= ls.length;
  var passed = complete && avg >= 60;
  return { total: ls.length, attempted: attempted, avg: avg, complete: complete, passed: passed, missing: ls.filter(function (l) { return !isDone(l.id); }) };
}

function screenCert(sid) {
  var s = subj(sid);
  if (!s) return replaceTo('#/library');
  /* مادة موجودة بس مش في مسار الطالب: الشهادة ليها معنى لمواد المسار بس —
     لازم الطالب يعرف السبب بدل ما يرجع للمكتبة من غير كلام */
  if (myIds().indexOf(sid) < 0) {
    var mine = mySubjects().map(function (x) { return h(x.name); });
    setScreen('<div class="screen">' +
      topbar('شهادة ' + s.name, { back: '#/subject/' + sid, sub: 'مش في مسارك' }) +
      '<div class="card" style="text-align:center;padding:24px 18px">' +
        '<div style="width:56px;height:56px;border-radius:17px;background:var(--gold-soft);color:#8A6A1E;display:grid;place-items:center;margin:0 auto 12px">' + icon('alert') + '</div>' +
        '<h3 style="font-size:16px">الشهادة لمواد مسارك</h3>' +
        '<p style="color:var(--muted);font-size:13.5px;line-height:1.9;margin:6px 0 0">' +
          h(s.name) + ' مش ضمن مسارك، فشهادتها مش بتتحسب. الشهادة بتتاح لمواد مسارك: ' +
          (mine.length ? mine.join('، ') : 'افتح المكتبة واختار مسارك الأول') + '.' +
        '</p>' +
      '</div>' +
      '<div class="pad" style="margin-top:14px">' +
        '<button type="button" class="btn primary block" data-go="#/library">' + icon('library') + 'افتح المكتبة</button>' +
        '<button type="button" class="btn block" style="margin-top:9px" data-go="#/subject/' + sid + '">' + icon('book') + 'ارجع لمادة ' + h(s.name) + '</button>' +
      '</div><div class="gap-8"></div></div>',
      { active: 'more', screen: 'cert' });
    return;
  }
  var c = certState(sid);
  var p = pathOf(state.path);
  var code = certCode(sid);
  var today = arDate(Date.now());
  var body;

  if (c.passed) {
    body = '<div class="cert" id="certCard">' +
        '<div class="cert-in">' +
          '<span class="cert-seal">' + icon('award') + '</span>' +
          '<div class="cert-kicker">شهادة إتمام</div>' +
          '<div class="cert-name">' + h(state.name) + '</div>' +
          '<div class="cert-line">أتمّ دراسة مادة</div>' +
          '<div class="cert-subject" style="color:' + s.color + '">' + h(s.name) + '</div>' +
          '<div class="cert-line">في مسار <b>' + h(p ? p.name : '') + '</b></div>' +
          '<div class="cert-score">' + arNum(c.avg) + '٪</div>' +
          '<div class="cert-line" style="font-size:11.5px;color:var(--muted)">متوسط آخر محاولة في ' + arNum(c.total) + ' دروس</div>' +
          '<div class="cert-foot"><span>' + today + '</span><span class="cert-code">' + code + '</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="pad" style="display:flex;gap:9px">' +
        '<button type="button" class="btn primary" style="flex:1.4" id="saveCert">' + icon('download') + 'احفظها صورة</button>' +
        '<button type="button" class="btn" style="flex:1" data-go="#/subject/' + sid + '">' + icon('book') + 'المادة</button>' +
      '</div>' +
      '<div class="pad" style="margin-top:10px"><div id="certPreview" hidden></div></div>' +
      '<div class="gap-3"></div>' +
      '<p class="legal" style="padding:0 var(--pad) 8px">رقم التحقق <span class="cert-code" style="font-family:var(--kufi);color:var(--ink-3)">' + code + '</span> ثابت لكل شهادة، وتقدر تقارنه بأي نسخة من الشهادة.</p>';
  } else {
    var pctDone = pct(c.attempted, c.total);
    body = '<div class="card" style="text-align:center;padding:24px 18px">' +
        '<div style="width:56px;height:56px;border-radius:17px;background:var(--gold-soft);color:#8A6A1E;display:grid;place-items:center;margin:0 auto 12px">' + icon('lock') + '</div>' +
        '<h3 style="font-size:16px">الشهادة لسه مقفولة</h3>' +
        '<p style="color:var(--muted);font-size:13.5px;line-height:1.9;margin:6px 0 16px">' +
          (c.complete
            ? 'خلصت كل دروس ' + h(s.name) + '، ومتوسطك ' + pctTxt(c.avg) + '. محتاج ' + pctTxt(60) + ' على الأقل عشان الشهادة تتفتح — جرّب الكويز تاني في الدروس اللي درجتك فيها أقل.'
            : 'الشهادة بتتفتح لما تخلّص كويزات كل دروس ' + h(s.name) + ' ويبقى متوسطك ٦٠٪ على الأقل.') +
        '</p>' +
        '<div style="text-align:start;max-width:280px;margin:0 auto">' +
          '<div style="display:flex;align-items:center;gap:9px;font-size:13px;margin-bottom:9px;color:' + (c.complete ? 'var(--green)' : 'var(--muted)') + '">' +
            icon('check') + '<span>خلصت ' + arNum(c.attempted) + ' من ' + arNum(c.total) + ' دروس</span></div>' +
          '<div class="bar" style="margin-bottom:14px"><i style="width:' + pctDone + '%"></i></div>' +
          '<div style="display:flex;align-items:center;gap:9px;font-size:13px;color:' + (c.avg >= 60 ? 'var(--green)' : 'var(--muted)') + '">' +
            icon('target') + '<span>متوسطك ' + pctTxt(c.avg) + ' — المطلوب ' + pctTxt(60) + '</span></div>' +
          '<div class="bar gold" style="margin-top:9px"><i style="width:' + Math.min(100, c.avg) + '%"></i></div>' +
        '</div>' +
      '</div>' +
      (c.missing.length ? '<div class="section-h"><h2>فاضل تخلص</h2><p>' + arNum(c.missing.length) + ' درس</p></div>' +
        '<div class="pad">' + c.missing.map(function (l) {
          return '<button type="button" class="lesson-row" data-go="#/lesson/' + l.id + '/quiz">' +
            '<span class="num">' + icon('question') + '</span>' +
            '<span class="lt"><b>' + h(l.title) + '</b><span>' + minutesWord(lessonMinutes(l)) + '</span></span>' +
            '<span class="score">ابدأ</span></button>';
        }).join('') + '</div>' : '') +
      '<div class="pad"><button type="button" class="btn primary block" data-go="#/subject/' + sid + '">' + icon('book') + 'روح لدروس ' + h(s.name) + '</button></div>';
  }

  setScreen('<div class="screen">' + topbar('شهادة ' + s.name, { back: '#/subject/' + sid, sub: c.passed ? 'جاهزة' : 'لسه مقفولة' }) + body + '<div class="gap-8"></div></div>',
    { active: 'more', screen: 'cert', after: function () {
      var btn = document.getElementById('saveCert');
      if (btn) btn.onclick = function () { saveCertificate(s, c, p, today, code, btn); };
    } });
}

function saveCertificate(s, c, p, today, code, btn) {
  btn.disabled = true;
  var old = btn.innerHTML;
  btn.innerHTML = icon('refresh') + 'بيتحفظ…';

  function slug() {
    return String(s.id || 'subject').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  }

  function draw() {
    var W = 1200, H = 850;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.direction = 'rtl';
    g.textAlign = 'center';

    /* خلفية كحلية */
    g.fillStyle = '#0B1226'; g.fillRect(0, 0, W, H);
    var bg = g.createRadialGradient(W / 2, 60, 40, W / 2, 60, W * 0.9);
    bg.addColorStop(0, 'rgba(34,197,94,.10)');
    bg.addColorStop(1, 'rgba(11,18,38,0)');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);

    /* نقط زخرفية */
    g.fillStyle = '#1E293B';
    for (var y = 74; y < H - 60; y += 26) {
      for (var x = 74; x < W - 60; x += 26) {
        var dx = (x - W / 2) / (W / 2), dy = (y - H / 2) / (H / 2);
        if (dx * dx + dy * dy > 0.5) { g.beginPath(); g.arc(x, y, 1.4, 0, Math.PI * 2); g.fill(); }
      }
    }

    /* إطار ذهبي مزدوج */
    g.strokeStyle = '#F0B429'; g.lineWidth = 5;
    g.strokeRect(30, 30, W - 60, H - 60);
    g.strokeStyle = 'rgba(240,180,41,.45)'; g.lineWidth = 1.5;
    g.strokeRect(48, 48, W - 96, H - 96);

    /* علامة TX بالتاج الذهبي */
    var lx = W / 2, ly = 92, lw = 78;
    g.save();
    g.beginPath();
    var rr = 22;
    g.moveTo(lx - lw / 2 + rr, ly);
    g.lineTo(lx + lw / 2 - rr, ly);
    g.quadraticCurveTo(lx + lw / 2, ly, lx + lw / 2, ly + rr);
    g.lineTo(lx + lw / 2, ly + lw - rr);
    g.quadraticCurveTo(lx + lw / 2, ly + lw, lx + lw / 2 - rr, ly + lw);
    g.lineTo(lx - lw / 2 + rr, ly + lw);
    g.quadraticCurveTo(lx - lw / 2, ly + lw, lx - lw / 2, ly + lw - rr);
    g.lineTo(lx - lw / 2, ly + rr);
    g.quadraticCurveTo(lx - lw / 2, ly, lx - lw / 2 + rr, ly);
    g.closePath();
    g.fillStyle = '#111A2E'; g.fill();
    g.strokeStyle = 'rgba(34,197,94,.55)'; g.lineWidth = 2; g.stroke();
    g.restore();

    g.textAlign = 'left';
    g.fillStyle = '#F8FAFC';
    g.font = '700 34px "Noto Kufi Arabic", sans-serif';
    g.fillText('T', lx - 22, ly + 54);
    g.fillStyle = '#22C55E';
    g.fillText('X', lx + 2, ly + 54);

    /* تاج ذهبي */
    g.fillStyle = '#F0B429';
    g.beginPath();
    g.moveTo(lx - lw / 2 - 16, ly + 2);
    g.lineTo(lx - lw / 2 + 8, ly + 2);
    g.lineTo(lx - lw / 2 - 4, ly + 22);
    g.closePath(); g.fill();
    g.fillRect(lx - lw / 2 - 18, ly - 4, 28, 6);

    g.textAlign = 'center';

    /* عنوان */
    g.fillStyle = '#F0B429';
    g.font = '700 20px "Noto Kufi Arabic", sans-serif';
    g.fillText('شهادة إتمام', W / 2, 236);

    /* الاسم — تصغير تدريجي ولف على سطرين لو طويل */
    g.fillStyle = '#F8FAFC';
    var nameTxt = String(state.name || '');
    var maxW = 840;
    var sizes = [62, 56, 50, 44, 38, 32];
    var useSize = 32;
    for (var si = 0; si < sizes.length; si++) {
      g.font = '700 ' + sizes[si] + 'px "Noto Naskh Arabic", serif';
      if (g.measureText(nameTxt).width <= maxW) { useSize = sizes[si]; break; }
    }
    g.font = '700 ' + useSize + 'px "Noto Naskh Arabic", serif';
    var nameLines = [nameTxt];
    if (g.measureText(nameTxt).width > maxW) {
      var words = nameTxt.split(' ');
      var mid = Math.ceil(words.length / 2);
      nameLines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
    }
    if (nameLines.length === 1) {
      g.fillText(nameLines[0], W / 2, 330);
    } else {
      g.fillText(nameLines[0], W / 2, 312);
      g.fillText(nameLines[1], W / 2, 312 + Math.round(useSize * 1.05));
    }

    g.fillStyle = '#9AA6C0';
    g.font = '400 25px "Noto Naskh Arabic", serif';
    g.fillText('أتمّ دراسة مادة', W / 2, 386);

    /* المادة */
    g.fillStyle = '#22C55E';
    g.font = '700 44px "Noto Kufi Arabic", sans-serif';
    g.shadowColor = 'rgba(34,197,94,.55)'; g.shadowBlur = 18;
    g.fillText(s.name, W / 2, 448);
    g.shadowBlur = 0;

    g.fillStyle = '#C6CFE3';
    g.font = '400 23px "Noto Naskh Arabic", serif';
    g.fillText('في مسار ' + (p ? p.name : ''), W / 2, 500);

    /* النسبة */
    g.direction = 'ltr';
    g.fillStyle = '#4ADE80';
    g.font = '700 84px "Noto Kufi Arabic", sans-serif';
    g.shadowColor = 'rgba(74,222,128,.45)'; g.shadowBlur = 24;
    g.fillText(String(c.avg) + '%', W / 2, 614);
    g.shadowBlur = 0;
    g.direction = 'rtl';

    g.fillStyle = '#9AA6C0';
    g.font = '400 20px "Noto Naskh Arabic", serif';
    g.fillText('متوسط آخر محاولة في ' + arNum(c.total) + ' دروس', W / 2, 656);

    /* خط فاصل */
    g.strokeStyle = 'rgba(240,180,41,.35)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(W / 2 - 200, 706); g.lineTo(W / 2 + 200, 706); g.stroke();

    var MN = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    var nowD = new Date();
    var latDate = nowD.getDate() + ' ' + MN[nowD.getMonth()] + ' ' + nowD.getFullYear();
    g.fillStyle = '#94A3B8';
    g.font = '400 21px "Noto Naskh Arabic", serif';
    g.fillText(latDate, W / 2 - 160, 748);
    g.font = '700 19px "Noto Kufi Arabic", sans-serif';
    g.direction = 'ltr';
    g.fillStyle = '#94A3B8';
    g.fillText(code, W / 2 + 160, 748);
    g.direction = 'rtl';

    /* الحفظ: dataURL + a.download فقط */
    var dataUrl;
    try { dataUrl = cv.toDataURL('image/png'); } catch (e) { dataUrl = ''; }
    if (!dataUrl) {
      btn.disabled = false; btn.innerHTML = old;
      toast('المتصفح منع تكوين الصورة');
      return;
    }
    var a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'TadreebX-cert-' + slug() + '.png';
    document.body.appendChild(a);
    a.click();
    a.remove();

    /* تأكيد بصري + معاينة */
    btn.disabled = false;
    btn.innerHTML = icon('check') + 'اتحفظت ✓';
    var host = document.getElementById('certPreview');
    if (host) {
      host.innerHTML = '<img alt="معاينة الشهادة" src="' + dataUrl + '" style="width:100%;border-radius:14px;border:1px solid rgba(240,180,41,.35);box-shadow:0 18px 40px -26px rgba(0,0,0,.9)">';
      host.hidden = false;
    }
    toast('الشهادة اتحفظت في صور الجهاز');
    setTimeout(function () {
      if (btn) btn.innerHTML = old;
    }, 2000);
  }

  function tryDraw(n) {
    var ok = true;
    try {
      ok = !!(document.fonts && document.fonts.check('700 44px "Noto Kufi Arabic"') && document.fonts.check('400 25px "Noto Naskh Arabic"'));
    } catch (e) { ok = false; }
    if (ok || n >= 3) { draw(); return; }
    setTimeout(function () { tryDraw(n + 1); }, 150);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { tryDraw(0); }).catch(function () { tryDraw(0); });
  else tryDraw(0);
}
