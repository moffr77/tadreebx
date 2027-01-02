import fs from 'fs';
import { execSync } from 'child_process';
import path from 'path';

import { fileURLToPath } from 'url';
const ROOT = process.env.TX_ROOT || path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src');
const PROJ = path.join(ROOT, 'tadreebx');
const STAMP = Date.now();
const OUT = path.join(ROOT, 'dist.new.' + STAMP); /* مجلد جديد كل بناء — حذف مجلد قديم فيه آلاف الملفات على الـFS ده بياخد دقايق، فبنعمله في الخلفية */

const T0 = Date.now();
const tick = (m) => console.log('⏱ ' + ((Date.now() - T0) / 1000).toFixed(1) + 's ' + m);
/* وسائط ثابتة: نربطها hardlink بدل ما ننسخها — النسخ/الحذف هو اللي كان بيخلي البناء دقايق */
const MEDIA_CACHE = path.join(ROOT, '.mediacache');
function ensureCache(src, name) {
  const dst = path.join(MEDIA_CACHE, name);
  if (!fs.existsSync(dst)) {
    fs.mkdirSync(MEDIA_CACHE, { recursive: true });
    const tmp = dst + '.tmp';
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.cpSync(src, tmp, { recursive: true });
    fs.renameSync(tmp, dst);
    console.log('كاش الميديا: اتعمّر ' + name);
  }
  return dst;
}
function linkTree(src, dst) {
  let linked = 0, copied = 0;
  const walk = (s, d) => {
    fs.mkdirSync(d, { recursive: true });
    for (const f of fs.readdirSync(s)) {
      const sp = path.join(s, f), dp = path.join(d, f);
      const st = fs.statSync(sp);
      if (st.isDirectory()) walk(sp, dp);
      else if (st.isFile()) {
        try { fs.linkSync(sp, dp); linked++; }
        catch (e) { fs.copyFileSync(sp, dp); copied++; }
      }
    }
  };
  if (fs.existsSync(src)) walk(src, dst);
  return { linked, copied };
}
const read = (p) => fs.readFileSync(p, 'utf8');
const fonts = read(path.join(PROJ, 'fonts/fonts.css'));
const cssFiles = fs.readdirSync(SRC).filter(f => f.endsWith('.css')).sort();
const appCss = cssFiles.map(f => read(path.join(SRC, f))).join('\n');
const dataBase = read(path.join(SRC, 'data.base.js'));
const dataExtra = '';  /* الدروس التجريبية مش بتتحمّل — المحتوى كله من data/ */
const dataLessons2 = '';  /* المحتوى مش مضمّن: بييجي من data/ وقت التشغيل */
const dataLoader = read(path.join(SRC, 'data.loader.js'));

/* مفيش سيرفر بعيد خلاص: الصور جوّه التطبيق بمسار نسبي (pages/...)، والصوت جوّه التطبيق (./audio/...).
   الإعدادين القديمين (src/pages-remote.json و src/audio-remote.json) اتشالوا: كانوا بيشاوروا
   على مسار مش موجود في الريبو، و TX_PAGES_REMOTE (اللي كان data.loader.js بيقراه كـfallback)
   بقى مش موجود، فالصور بتتطلب محليًا بس. */

/* المحتوى بعيد على GitHub Pages — إعداد واحد، في مكان واحد، ومفيش غيره. */
const CONTENT_BASE = 'https://moffr77.github.io/tadreebx/';

const jsDir = path.join(SRC, 'js');
const jsFiles = fs.readdirSync(jsDir).filter(f => f.endsWith('.js')).sort();
const appJs = jsFiles.map(f => `\n/* ---- ${f} ---- */\n` + read(path.join(jsDir, f))).join('\n');

/* ---------- السبورة ---------- */
/* السبورة بقت شاشة أصلية جوه التطبيق (src/board.css + src/js/31-board.js):
   مفيش iframe ولا srcdoc ولا نسخة تانية من الخطوط جوه الملف. */

/* ---------- الصوت ----------
   الصوت بقى ملفات خارجية: ./audio/<lessonId>/<n>.mp3 + ./audio/durations.json
   مفيش base64 جوه الـHTML خلاص (٢٥ دقيقة صوت = ١٢ ميجا لوحدهم).
*/
/* مصدر الصوت الثابت: 340 ملف مسترجَعين من TadreebX-1.0.5.apk (assets/audio).
   لو المصدر ناقص أو فاضي البناء بيفشل — مش بيطلع أخضر وهو ساكت. (حصل مرة: 56 م.ب صوت اختفوا
   والبناء فضل أخضر، والنسخة طلعت بلا صوت.) */
const AUDIO_SRC = path.join(ROOT, 'audio-src');
const MIN_AUDIO_FILES = 340;
const MIN_TEXT_LESSONS = 23;
/* بنك أسئلة كتب الوزارة: ٥٢٨ سؤال (٣١٩ عربي ج١ + ١٣٠ عربي ج٢ + ٧٩ كيمياء ج٢) */
const BANK_SRC = path.join(ROOT, 'quizbank-src/quizbank.json');
/* قائمة الإخفاء: مصدر واحد في src/js/00-core.js — البناء بيقراها ويطبّقها */
const CORE_SRC = fs.readFileSync(path.join(ROOT, 'src/js/00-core.js'), 'utf8');
const HIDDEN = (() => {
  const m = CORE_SRC.match(/var HIDDEN = \{([\s\S]*?)\};/);
  const o = {};
  if (m) {
    const body = m[1].replace(/\/\*[\s\S]*?\*\//g, '');
    for (const part of body.split(',')) {
      const mm = part.match(/(\w+)\s*:\s*(true|false)/);
      if (mm) o[mm[1]] = mm[2] === 'true';
    }
  }
  return o;
})();
console.log('قائمة الإخفاء:', JSON.stringify(HIDDEN));
const MIN_BANK_QUESTIONS = 588;
const TX_AUDIO = {};
/* المدد الحقيقية بالمللي ثانية لكل الدروس (من ملفات durations.json بالظبط،
   الجديدة بالثواني × ١٠٠٠ والكيمياء كانت بالمللي أصلاً) — مفيش أي حساب أو تقدير هنا */
const TX_DUR = JSON.parse(read(path.join(SRC, 'durations.merged.json')));
let audioFiles = 0;
if (fs.existsSync(AUDIO_SRC)) {
  const walk = (d) => fs.readdirSync(d).forEach((f) => {
    const fp = path.join(d, f);
    if (fs.statSync(fp).isDirectory()) walk(fp);
    else if (f.endsWith('.mp3')) audioFiles++;
  });
  walk(AUDIO_SRC);
}
if (audioFiles < MIN_AUDIO_FILES) {
  console.error('');
  console.error('✗✗ البناء اتوقف: مصدر الصوت ناقص — مش هنطلع نسخة بلا صوت.');
  console.error('   المصدر: ' + AUDIO_SRC);
  console.error('   لقيت ' + audioFiles + ' ملف mp3 · الحد الأدنى ' + MIN_AUDIO_FILES);
  console.error('   الاسترجاع: unzip -j TadreebX-1.0.5.apk "assets/audio/*" -d ' + AUDIO_SRC);
  console.error('   dist مابيتلمسش.');
  process.exit(1);
}

/* ---------- الأيقونات ---------- */
const ico192 = fs.readFileSync(path.join(PROJ, 'icons/icon-192.png')).toString('base64');
const ico512 = fs.readFileSync(path.join(PROJ, 'icons/icon-512.png')).toString('base64');

const manifest = {
  name: 'TadreebX — تدريب البكالوريا',
  short_name: 'TadreebX',
  lang: 'ar', dir: 'rtl',
  start_url: '.', scope: '.',
  display: 'standalone',
  background_color: '#F6F4EF',
  theme_color: '#0E5C4A',
  icons: [
    { src: 'data:image/png;base64,' + ico192, sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
    { src: 'data:image/png;base64,' + ico512, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
  ]
};

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#F6F4EF">
<title>TadreebX — تدريب البكالوريا</title>
<meta name="description" content="تطبيق تدريب لطلبة البكالوريا: شرح مكتوب، سبورة بتترسم خطوة خطوة، كويزات وامتحانات، وشهادة إتمام. مجاني بالكامل وبيشتغل على جهازك.">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="icon" type="image/png" href="data:image/png;base64,${ico192}">
<link rel="apple-touch-icon" href="data:image/png;base64,${ico192}">
<link rel="manifest" href='data:application/manifest+json,${encodeURIComponent(JSON.stringify(manifest))}'>
<style>
${fonts}
${appCss}
</style>
</head>
<body>
<div id="app"></div>
<div id="sheet" class="sheet-host" hidden></div>
<div id="toast" class="toast" hidden></div>
<script>
${dataBase}
${dataExtra}
${dataLoader}
<\/script>
<script>window.TX_AUDIO = {}; window.TX_DUR = ${JSON.stringify(TX_DUR)}; window.TX_CONTENT_BASE = ${JSON.stringify(CONTENT_BASE)};<\/script>
<script>
${appJs}
<\/script>
</body>
</html>
`;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), html);
tick('index.html written');
/* sw.js بيتشحن: الموقع نفسه لازم يشتغل من غير نت (قرار ٣٠ ديسمبر — الويب هو اللي بيتسلّم دلوقتي) */
try { const swSrc = fs.readFileSync(path.join(ROOT, 'src/sw.js'), 'utf8').replace('__BUILD_STAMP__', String(Date.now())); fs.writeFileSync(path.join(OUT, 'sw.js'), swSrc); console.log('sw.js: اتشحن (' + fs.statSync(path.join(OUT,'sw.js')).size + ' بايت)'); } catch (e) { console.error('✗ sw.js مش موجود في src — البناء اتوقف'); process.exit(1); }

/* حزمة المحتوى: manifest + فهرس كل مادة + ملف لكل درس + امتحانات */
const CONTENT_SRC = process.env.TX_CONTENT || '/downloads/tx/export/pkg_real';
tick('before data copy');
const OUT_DATA = path.join(OUT, 'data');
fs.rmSync(OUT_DATA, { recursive: true, force: true });
if (fs.existsSync(CONTENT_SRC)) {
  const PAGES_SRC = path.join(CONTENT_SRC, 'pages');
  fs.cpSync(CONTENT_SRC, OUT_DATA, { recursive: true, filter: (p) => p !== PAGES_SRC && !p.startsWith(PAGES_SRC + path.sep) });
  const pg = linkTree(PAGES_SRC, path.join(OUT_DATA, 'pages'));
  console.log('صور الصفحات: ' + pg.linked + ' ربط · ' + pg.copied + ' نسخ');
  const files = fs.readdirSync(OUT_DATA);
  const lessons = files.filter(f => f.startsWith('lesson-')).length;
  const bytes = files.reduce((a, f) => { const st = fs.statSync(path.join(OUT_DATA, f)); return a + (st.isFile() ? st.size : 0); }, 0);
  console.log('content:', CONTENT_SRC, '| lesson files', lessons, '| total', (bytes / 1048576).toFixed(2), 'MB');

  /* أسئلة البوت: مصدر واحد للحقيقة. لو TX_QUESTIONS_URL متحدد، بنجيب الفهرس وملف كل درس
     وقت البناء وندمجهم في ملفات الدروس. أي فشل في الجلب = البناء يقف (مفيش نسخة ناقصة). */
  if (process.env.TX_QUESTIONS_URL || process.env.TX_QUESTIONS_DIR) {
    const { syncQuestions } = await import('./scripts/questions-sync.mjs');
    try {
      const qs = await syncQuestions({ url: process.env.TX_QUESTIONS_URL, dir: process.env.TX_QUESTIONS_DIR, dataDir: OUT_DATA });
      globalThis.__botQuestions = qs;
      console.log('أسئلة البوت: ' + qs.lessons + ' درس · ' + qs.questions + ' سؤال (الفهرس ' + qs.indexCount + ' درس)');
    } catch (e) {
      console.error('');
      console.error('✗✗ البناء اتوقف: ' + e.message);
      console.error('   مفيش نسخة ناقصة بتطلع. صلّح المصدر أو شيل TX_QUESTIONS_URL.');
      process.exit(1);
    }
  }
  /* بنك الأسئلة: مصدر ثابت جوّه المشروع — لو مش موجود البناء بيقف */
  if (!fs.existsSync(BANK_SRC)) {
    console.error('');
    console.error('✗✗ البناء اتوقف: مفيش بنك أسئلة في ' + BANK_SRC);
    console.error('   الاسترجاع: python3 mk-quizbank.py (من ملفات البنك في /downloads)');
    process.exit(1);
  }
  if (HIDDEN.quizbank) {
    fs.rmSync(path.join(OUT_DATA, 'quizbank.json'), { force: true });
    console.log('البنك القديم (٥٨٨): مخفي (HIDDEN.quizbank) — الملف المصدر موجود ومش بيتشحن');
  } else {
    fs.copyFileSync(BANK_SRC, path.join(OUT_DATA, 'quizbank.json'));
  }

  /* بنك «امتحن نفسك»: ملف لكل مادة جوّه data/emtehen/ — مصدر ثابت، ولو ناقص البناء بيقف */
  const EMB_SRC = path.join(ROOT, 'quizbank-src/emtehen2');
  if (!fs.existsSync(EMB_SRC)) {
    console.error('');
    console.error('✗✗ البناء اتوقف: مفيش بنك امتحن نفسك في ' + EMB_SRC);
    console.error('   الاسترجاع: python3 mk-term2.py /downloads/term2-*.json');
    process.exit(1);
  }
  const EMB_OUT = path.join(OUT_DATA, 'term2');
  if (HIDDEN.emtehen2) {
    fs.rmSync(EMB_OUT, { recursive: true, force: true });
    console.log('البنك الجديد: مخفي (HIDDEN.emtehen2) — الملفات المصدر موجودة ومش بتتنسخ');
  } else {
  fs.rmSync(EMB_OUT, { recursive: true, force: true });
  fs.mkdirSync(EMB_OUT, { recursive: true });
  const embFiles = fs.readdirSync(EMB_SRC).filter(f => f.endsWith('.json'));
  if (!embFiles.length) {
    console.error('✗✗ البناء اتوقف: مجلد بنك امتحن نفسك فاضي');
    process.exit(1);
  }
  for (const f of embFiles) fs.copyFileSync(path.join(EMB_SRC, f), path.join(EMB_OUT, f));
  console.log('بنك امتحن نفسك:', embFiles.length + ' مادة', '|', embFiles.join(','));

  /* امتحانات المادة بتتولّد من نفس البنك الجديد (درس/وحدة/ترم/نهائي) */
  const hashOf = (s2) => { let h = 2166136261; for (let i = 0; i < s2.length; i++) { h ^= s2.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
  const take = (arr, n) => arr.slice().sort((a, b) => hashOf(a.qid) - hashOf(b.qid)).slice(0, n);
  let examTotal = 0;
  for (const f of embFiles) {
    const d = JSON.parse(fs.readFileSync(path.join(EMB_OUT, f), 'utf8'));
    const code = d.code;
    const toQ = (q, lid) => ({ qid: q[0], q: q[1], options: q[2], a: q[3], why: q[5] || '', chunk: '', lesson: lid || '', term: 2, toppedUp: false });
    const lessonExams = [], unitExams = [], all = [];
    const byUnit = new Map();
    for (const g of (d.groups || [])) {
      const qs = (g.q || []).map(q => toQ(q, g.appLesson || ''));
      all.push(...qs);
      if (qs.length) lessonExams.push({ id: 'exam-' + (g.appLesson || g.key), lesson: g.appLesson || g.key, term: 2, questions: take(qs, 10) });
      const u = g.unit || d.name;
      if (!byUnit.has(u)) byUnit.set(u, []);
      byUnit.get(u).push(...qs);
    }
    for (const [u, qs] of byUnit) if (qs.length) unitExams.push({ id: 'exam-unit-' + code + '-' + hashOf(u).toString(16).slice(0, 8), unit: u, term: 2, lessons: [], questions: take(qs, 20) });
    const termExams = all.length ? [{ id: 'exam-term2-' + code, term: 2, lessons: [], questions: take(all, 30) }] : [];
    const finalExam = all.length ? { id: 'exam-final-' + code, terms: [2], questions: take(all, 40) } : { id: 'exam-final-' + code, terms: [], questions: [] };
    fs.writeFileSync(path.join(OUT_DATA, 'exams-' + code + '.json'), JSON.stringify({ code, lessonExams, unitExams, termExams, finalExam }));
    const n = lessonExams.reduce((a, e) => a + e.questions.length, 0) + unitExams.reduce((a, e) => a + e.questions.length, 0)
      + termExams.reduce((a, e) => a + e.questions.length, 0) + finalExam.questions.length;
    examTotal += n;
    console.log('امتحانات ' + code + ': ' + lessonExams.length + ' درس · ' + unitExams.length + ' وحدة · ' + termExams.length + ' ترم · نهائي ' + finalExam.questions.length + ' — ' + n + ' سؤال');
  }
  globalThis.__examTotal = examTotal;
  }

  /* ---------- تصحيح الـmanifest والعناوين بعد نسخ الحزمة ----------
     الحزمة بتطلع أرقام الـcorpus (٧٨٦ درس) وأسماء مؤقتة لدروس مؤلَّفة،
     والطالب بيشوف ١٩٠. الرقمين لازم يتطابقوا، ومفيش مادة فاضية ولا عنوان «درس بدون عنوان». */
  try {
    const mfPath = path.join(OUT_DATA, 'manifest.json');
    const mf = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
    /* عناوين حقيقية من الـcorpus المؤلَّف */
    const realTitle = {};
    try {
      const c = JSON.parse(fs.readFileSync('/downloads/tx/export/c23.json', 'utf8'));
      const L = c.lessons || c;
      for (const l of L) if (l && l.id && l.title) realTitle[l.id] = l.title;
    } catch (e) {}
    const PLACEHOLDER = /^(درس بدون عنوان|placeholder)$/;
    let fixed = 0;
    for (const f of fs.readdirSync(OUT_DATA).filter(f => /^lesson-.*[.]json$/.test(f))) {
      const fp = path.join(OUT_DATA, f);
      const l = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (PLACEHOLDER.test(String(l.title || '')) && realTitle[l.id]) { l.title = realTitle[l.id]; fs.writeFileSync(fp, JSON.stringify(l)); fixed++; }
    }
    for (const f of fs.readdirSync(OUT_DATA).filter(f => /^subject-.*[.]json$/.test(f))) {
      const fp = path.join(OUT_DATA, f);
      const sj = JSON.parse(fs.readFileSync(fp, 'utf8'));
      let touched = false;
      for (const l of (sj.lessons || [])) {
        if (PLACEHOLDER.test(String(l.title || '')) && realTitle[l.id]) { l.title = realTitle[l.id]; touched = true; fixed++; }
      }
      if (touched) fs.writeFileSync(fp, JSON.stringify(sj));
    }
    /* إخفاء دروس معيّنة من العرض فقط (بدون حذف الملفات): قائمة hidden-lessons.json */
    let hiddenN = 0;
    try {
      const hf = '/downloads/lists/hidden-lessons.json';
      if (fs.existsSync(hf)) {
        const hj = JSON.parse(fs.readFileSync(hf, 'utf8'));
        const hid = new Set([...(hj.hidden?.empty || []), ...(hj.hidden?.duplicate || [])]);
        for (const f of fs.readdirSync(OUT_DATA).filter(f => /^subject-.*[.]json$/.test(f))) {
          const fp = path.join(OUT_DATA, f);
          const sj = JSON.parse(fs.readFileSync(fp, 'utf8'));
          const b4 = (sj.lessons || []).length;
          sj.lessons = (sj.lessons || []).filter(l => !hid.has(l.id));
          if (sj.lessons.length !== b4) { fs.writeFileSync(fp, JSON.stringify(sj)); hiddenN += b4 - sj.lessons.length; }
        }
        console.log('إخفاء من العرض:', hid.size, 'درس · اتشال', hiddenN, 'من فهارس المواد (الملفات موجودة زي ما هي)');
      }
    } catch (e) { console.error('✗✗ البناء اتوقف: إخفاء الدروس فشل — ' + e.message); process.exit(1); }
    /* أرقام كروت المواد = اللي جوه الفهرس فعلاً بعد الإخفاء، مش أرقام الـcorpus */
    let servedN = 0;
    for (const s2 of (mf.subjects || [])) {
      try {
        const sj = JSON.parse(fs.readFileSync(path.join(OUT_DATA, 'subject-' + s2.code + '.json'), 'utf8'));
        s2.lessons = (sj.lessons || []).length;
        servedN += s2.lessons;
      } catch (e) {}
    }
    mf.counts.servedLessons = servedN;
    console.log('أرقام الكروت: ' + servedN + ' درس معروض على ' + (mf.subjects || []).length + ' مادة');
    /* مفيش مادة فاضية، والأرقام تساوي اللي الطالب بيشوفه */
    const lessonN = fs.readdirSync(OUT_DATA).filter(f => /^lesson-.*[.]json$/.test(f)).length;
    const before = (mf.subjects || []).length;
    mf.subjects = (mf.subjects || []).filter(s => (s.lessons || 0) > 0);
    mf.counts = mf.counts || {};
    mf.counts.totalLessons = lessonN;
    mf.generatedAt = new Date().toISOString(); /* بصمة الإصدار: كاش المتصفح بيتمسح لما تتغيّر */
    mf.counts.verifiedLessons = lessonN;
    mf.counts.pendingLessons = 0;
    mf.counts.subjects = mf.subjects.length;
    if (!HIDDEN.emtehen2) {
      let t2 = 0;
      const t2dir1 = path.join(OUT_DATA, 'term2');
      if (fs.existsSync(t2dir1)) for (const f of fs.readdirSync(t2dir1).filter(x => x.endsWith('.json'))) {
        try { t2 += JSON.parse(fs.readFileSync(path.join(t2dir1, f), 'utf8')).total || 0; } catch (e) {}
      }
      mf.counts.verifiedQuestions = t2;
      console.log('manifest: verifiedQuestions =', t2, '(البنك الجديد)');
    }
    fs.writeFileSync(mfPath, JSON.stringify(mf));
    console.log('manifest:', lessonN, 'درس ·', mf.subjects.length, 'مادة (شيلنا', before - mf.subjects.length, ') · عناوين مصححة', fixed);
  } catch (e) { console.error('✗✗ البناء اتوقف: تصحيح الـmanifest فشل — ' + e.message); process.exit(1); }

  /* حرس الدروس المؤلَّفة: لو الـcorpus رجع للنسخة اللي من غير الـ23 درس، البناء بيقف.
     (حصل فعلًا: rebuild رجّع 167 درس بس وضيّع الـ23 والـ230 سؤال وهو "أخضر".) */
  let textN = 0;
  for (const f of files.filter(f => f.startsWith('lesson-'))) {
    try { const l = JSON.parse(fs.readFileSync(path.join(OUT_DATA, f), 'utf8')); if (l.mode !== 'pages' && l.mode !== 'image') textN++; } catch (e) {}
  }
  if (textN < MIN_TEXT_LESSONS) {
    console.error('');
    console.error('✗✗ البناء اتوقف: الدروس النصية المؤلَّفة ناقصة — ' + textN + ' من ' + MIN_TEXT_LESSONS + '.');
    console.error('   المحتوى: ' + CONTENT_SRC);
    console.error('   غالبًا الـcorpus/bank غلط: استخدم c_merged.json و b_merged.json (فيهم الـ23 درس).');
    process.exit(1);
  }
}

/* اللعبة: ملفات مستقلة جانب index.html (مسار نسبي: game/run.html) */
const GAME_SRC = path.join(SRC, 'game');
if (fs.existsSync(GAME_SRC)) {
  const OUT_GAME = path.join(OUT, 'game');
  fs.rmSync(OUT_GAME, { recursive: true, force: true });
  fs.cpSync(GAME_SRC, OUT_GAME, { recursive: true });
  const g = fs.readdirSync(OUT_GAME);
  if (g.indexOf('run.html') < 0 || g.indexOf('run.js') < 0) { console.error('✗✗ البناء اتوقف: اللعبة ناقصة (run.html/run.js)'); process.exit(1); }
  /* البنك المدمج في اللعبة: لو مخفي، الملف المولّد يطلع ببنك فاضي (الأسئلة مش بتتشحن أصلًا) */
  if (HIDDEN.gameOldBank) {
    /* بنك اللعبة بيتولّد من نفس مصدر البنك الجديد */
    const t2dir = path.join(OUT_DATA, 'term2');
    const bank = { lessons: [] };
    if (!HIDDEN.emtehen2 && fs.existsSync(t2dir)) {
      let lid = 0;
      for (const f of fs.readdirSync(t2dir).filter(x => x.endsWith('.json'))) {
        const d = JSON.parse(fs.readFileSync(path.join(t2dir, f), 'utf8'));
        const units = new Map();
        for (const g of (d.groups || [])) {
          const unit = g.unit || d.name;
          if (!units.has(unit)) units.set(unit, units.size + 1);
          lid++;
          bank.lessons.push({
            id: lid, t: g.title, s: d.name, b: unit, bid: units.get(unit),
            q: (g.q || []).map(q => ({ s: q[1], o: q[2], c: q[3], e: q[5] || '', x: '', p: q[4] || 0 }))
          });
        }
      }
    }
    bank.total = bank.lessons.reduce((a, l) => a + l.q.length, 0);
    const rp = path.join(OUT_GAME, 'run.js');
    const src = fs.readFileSync(rp, 'utf8');
    const lines = src.split(String.fromCharCode(10));
    let hit = 0;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].startsWith('var BANK=')) { lines[i] = 'var BANK=' + JSON.stringify(bank) + ';'; hit++; break; }
    }
    if (!hit) { console.error('✗✗ البناء اتوقف: مفيش سطر BANK في run.js'); process.exit(1); }
    fs.writeFileSync(rp, lines.join(String.fromCharCode(10)));
    console.log('game: البنك اتولّد من term2 — ' + bank.lessons.length + ' درس · ' + bank.lessons.reduce((a, l) => a + l.q.length, 0) + ' سؤال');
  }
  console.log('game:', g.join(','));
}

/* الصوت: ننسخ الملفات جانب index.html */
tick('before audio');
const OUT_AUDIO = path.join(OUT, 'audio');
fs.rmSync(OUT_AUDIO, { recursive: true, force: true });
fs.mkdirSync(OUT_AUDIO, { recursive: true });
/* مصدر واحد ثابت — اتأكد فوق إنه فيه 340 ملف على الأقل */
let audioSrc = AUDIO_SRC;
if (audioSrc) {
  /* dist/audio/<lessonId>/<n>.mp3  (نفس الشكل اللي التطبيق بيقرأ منه) */
  const au = linkTree(audioSrc, OUT_AUDIO);
  console.log('الصوت: ' + au.linked + ' ربط · ' + au.copied + ' نسخ');
  const countMp3 = (d) => { let n = 0; const w = (x) => fs.readdirSync(x).forEach(f => { const p = path.join(x, f); if (fs.statSync(p).isDirectory()) w(p); else if (f.endsWith('.mp3')) n++; }); w(d); return n; };
  const copied = countMp3(OUT_AUDIO);
  if (copied < MIN_AUDIO_FILES) {
    console.error('');
    console.error('✗✗ البناء اتوقف: اتنسخ ' + copied + ' ملف صوت من ' + audioFiles + ' — dist/audio ناقص.');
    process.exit(1);
  }
  /* بوابة الصوت: الصوت بيتولّد من board.steps[].say — فالبوابة تفحص الـsay نفسه،
     مش textMode بتاع الدرس (درس شرحه صور صفحات ممكن يكون الـsay بتاعه نضيف تمامًا).
     تمنع بس لو الخطوة نفسها مش مفهومة، وتقول السبب برقم ونوع. */
  try {
    const sayWhy = (say) => {
      const w = [];
      const s = String(say == null ? '' : say);
      if (!s.trim()) w.push('فاضي');
      else if (s.trim().length < 40) w.push('قصير');
      if (/\[\?\]/.test(s)) w.push('علامة [?]');
      if (/\^\(/.test(s)) w.push('^(…)');
      if (/&lt;|&gt;|&amp;/.test(s)) w.push('كيان HTML');
      if (/[\uE000-\uF8FF]/.test(s)) w.push('رمز خاص');
      if (/(.)\1{4,}/.test(s)) w.push('تكرار حرف');
      return w;
    };
    for (const id of fs.readdirSync(OUT_AUDIO)) {
      const dir = path.join(OUT_AUDIO, id);
      let isDir = false; try { isDir = fs.statSync(dir).isDirectory(); } catch (e) {}
      if (!isDir) continue;
      const lp = path.join(CONTENT_SRC, 'lesson-' + id + '.json');
      if (!fs.existsSync(lp)) continue;
      let L = null; try { L = JSON.parse(fs.readFileSync(lp, 'utf8')); } catch (e) { continue; }
      const st = (L.board && L.board.steps) || [];
      if (!st.length) continue;                 /* مفيش سبورة → مفيش أساس للحكم، سيب الصوت */
      const bad = [], reasons = {};
      for (const s of st) {
        const w = sayWhy(s.say);
        if (w.length) { bad.push(s.n); for (const x of w) reasons[x] = (reasons[x] || 0) + 1; }
      }
      if (bad.length) {
        fs.rmSync(dir, { recursive: true, force: true });
        const whyTxt = Object.keys(reasons).map((k) => k + '×' + reasons[k]).join(' · ');
        console.log('audio blocked: ' + id + ' — ' + bad.length + '/' + st.length + ' خطوة مكسورة (' + whyTxt + ') · أرقام: ' + bad.slice(0, 8).join(','));
      }
    }
  } catch (e) { console.log('فحص نص الصوت: ' + e.message); }
  if (fs.existsSync(path.join(audioSrc, 'durations.json'))) fs.copyFileSync(path.join(audioSrc, 'durations.json'), path.join(OUT_AUDIO, 'durations.json'));
  if (fs.existsSync(path.join(audioSrc, 'manifest.json'))) fs.copyFileSync(path.join(audioSrc, 'manifest.json'), path.join(OUT_AUDIO, 'manifest.json'));
}
/* لو الحزمة جابت مدد حقيقية، هي اللي تكسب على المدد المحسوبة */
if (audioSrc && fs.existsSync(path.join(audioSrc, 'durations.json'))) {
  try {
    const real = JSON.parse(fs.readFileSync(path.join(audioSrc, 'durations.json'), 'utf8'));
    for (const lid of Object.keys(real)) TX_DUR[lid] = real[lid];
  } catch (e) { console.log('durations.json في الحزمة مش مقروء:', e.message); }
}
fs.writeFileSync(path.join(OUT_AUDIO, 'durations.json'), JSON.stringify(TX_DUR));
fs.writeFileSync(path.join(OUT_AUDIO, 'durations.js'), 'window.TX_DUR = ' + JSON.stringify(TX_DUR) + ';\n');
const kb = (s) => (Buffer.byteLength(s, 'utf8') / 1024).toFixed(0) + ' KB';

/* ============================================================
   حرس واحد شامل — أرقام المخرجات النهائية، مش "البناء اشتغل".
   اتولد من ٣ باجات صامتة في نفس الليلة: صوت اختفى · ٢٣ درس و٢٣٠ سؤال
   اختفوا والبناء طلع "أخضر" · مسار صور غلط. أي رقم ناقص = وقف.
   لو العدد اتغير (درس جديد/سؤال جديد)، اتغيّر هنا وبس.
   ============================================================ */
const GUARD = { lessons: 503, textLessons: 50, questions: 230, mp3: 340, images: 3000, subjects: 12, htmlBytes: 500000, bankQuestions: 588,
  /* بنك «امتحن نفسك»: ٤٦٥٤ سطر − ٣٦١ مكرر = ٤٢٩٣ فريد */
  /* البنك الجديد (الترم التاني): الحد الأدنى اللي لازم يتشحن — الدفعات بتزيده */
  embTotal: 260,
  embSubjects: {} };
function guardOrDie() {
  const bad = [];
  const lessonsDir = path.join(OUT, 'data');
  const files = fs.existsSync(lessonsDir) ? fs.readdirSync(lessonsDir).filter(f => /^lesson-.*\.json$/.test(f)) : [];
  let textN = 0, pagesN = 0;
  for (const f of files) {
    try { const l = JSON.parse(fs.readFileSync(path.join(lessonsDir, f), 'utf8')); (l.mode === 'pages' || l.mode === 'image') ? pagesN++ : textN++; } catch (e) {}
  }
  /* العدّ بـfind مش بالـJS: المشي على ٣٤٠٠ ملف بـstatSync بيعلّق الـFS في الـsandbox */
  const countIn = (d, ext) => { if (!fs.existsSync(d)) return 0; try { return parseInt(execSync(`find ${JSON.stringify(d)} -type f -name '*${ext}' | wc -l`).toString().trim(), 10) || 0; } catch (e) { return 0; } };
  const mp3 = countIn(path.join(OUT, 'audio'), '.mp3');
  const imgs = countIn(path.join(OUT, 'data', 'pages'), '.webp') + countIn(path.join(OUT, 'data', 'pages'), '.jpg');
  let questions = 0, subjects = 0;
  try { const m = JSON.parse(fs.readFileSync(path.join(CONTENT_SRC, 'manifest.json'), 'utf8')); questions = (m.counts || {}).verifiedQuestions || 0; subjects = (m.counts || {}).subjects || 0; } catch (e) {}
  const htmlBytes = Buffer.byteLength(html, 'utf8');

  if (files.length !== GUARD.lessons) bad.push(`دروس ${files.length} ≠ ${GUARD.lessons}`);
  if (textN < GUARD.textLessons) bad.push(`دروس نصية ${textN} < ${GUARD.textLessons}`);
  if (questions < GUARD.questions) bad.push(`أسئلة ${questions} < ${GUARD.questions}`);
  if (mp3 < GUARD.mp3) bad.push(`mp3 ${mp3} < ${GUARD.mp3}`);
  if (imgs < GUARD.images) bad.push(`صور ${imgs} < ${GUARD.images}`);
  /* كل صورة مذكورة في ملف درس لازم تكون موجودة فعلاً في المخرجات —
     العدّ الإجمالي مش كفاية: صورة ناقصة واحدة بتطلّع صفحة فاضية للطالب. */
  {
    let want = 0, miss = [];
    for (const f of fs.readdirSync(OUT_DATA).filter(x => /^lesson-.*[.]json$/.test(x))) {
      let l; try { l = JSON.parse(fs.readFileSync(path.join(OUT_DATA, f), 'utf8')); } catch (e) { continue; }
      for (const pg of ((l.source && l.source.pages) || [])) {
        const fn = String(pg.file || (pg.n + '.jpg'));
        want++;
        if (!fs.existsSync(path.join(OUT_DATA, 'pages', l.id, fn))) miss.push(l.id + '/' + fn);
      }
    }
    if (miss.length) bad.push('صور مذكورة ومش موجودة: ' + miss.length + ' (مثال: ' + miss.slice(0, 3).join(' · ') + ')');
    else if (want) console.log('صور الدروس: ' + want + ' مذكورة · كلها موجودة');
  }
  if (subjects < GUARD.subjects) bad.push(`مواد ${subjects} < ${GUARD.subjects}`);
  if (htmlBytes < GUARD.htmlBytes) bad.push(`index.html ${htmlBytes} بايت < ${GUARD.htmlBytes}`);
  let bankN = 0;
  try { const qb = JSON.parse(fs.readFileSync(path.join(OUT, 'data', 'quizbank.json'), 'utf8')); for (const k of Object.keys(qb.lessons || {})) bankN += (qb.lessons[k].q || []).length; } catch (e) {}
  if (!HIDDEN.quizbank && bankN < GUARD.bankQuestions) bad.push(`أسئلة البنك ${bankN} < ${GUARD.bankQuestions}`);
  try {
    const mf = JSON.parse(fs.readFileSync(path.join(OUT, 'data', 'manifest.json'), 'utf8'));
    const empty = (mf.subjects || []).filter(s => !(s.lessons > 0));
    if (empty.length) bad.push(`مواد فاضية: ${empty.map(s => s.code).join(',')}`);
    if ((mf.counts || {}).totalLessons !== files.length) bad.push(`manifest totalLessons ${(mf.counts || {}).totalLessons} ≠ ${files.length}`);
    let ph = 0;
    for (const f of files) { const l = JSON.parse(fs.readFileSync(path.join(OUT, 'data', f), 'utf8')); if (/^(درس بدون عنوان|placeholder)$/.test(String(l.title || ''))) ph++; }
    if (ph) bad.push(`عناوين مؤقتة: ${ph}`);
  } catch (e) { bad.push('manifest مش مقروء'); }

  /* ---- الإخفاء: مفيش سؤال من مصدر مخفي بيوصل للطالب ---- */
  try {
    const htmlTxt = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
    if (htmlTxt.indexOf('var HIDDEN = {') < 0) bad.push('index.html: قائمة HIDDEN مش موجودة');
    for (const [k, v] of Object.entries(HIDDEN)) if (v && htmlTxt.indexOf(k + ': true') < 0) bad.push('HIDDEN.' + k + ' مش مفعّل في index.html');
  } catch (e) { bad.push('index.html مش مقروء'); }
  if (HIDDEN.quizbank && fs.existsSync(path.join(OUT_DATA, 'quizbank.json'))) bad.push('البنك القديم (٥٨٨) لسه بيتشحن رغم إنه مخفي');
  if (HIDDEN.emtehen && fs.existsSync(path.join(OUT_DATA, 'emtehen'))) bad.push('بنك امتحن نفسك القديم لسه بيتشحن رغم إنه مخفي');
  if (!HIDDEN.emtehen2 && !fs.existsSync(path.join(OUT_DATA, 'term2'))) bad.push('البنك الجديد (term2) مش متشحن');
  let gameQ = -1;
  if (HIDDEN.gameOldBank) {
    try {
      const gjs = fs.readFileSync(path.join(OUT, 'game', 'run.js'), 'utf8');
      const m2 = gjs.match(/var BANK=(\{[^\n]*\});/);
      if (!m2) bad.push('بنك اللعبة مش موجود في run.js');
      else {
        const gb = JSON.parse(m2[1]);
        gameQ = (gb.lessons || []).reduce((a, l) => a + (l.q || []).length, 0);
      }
    } catch (e) { bad.push('game/run.js مش مقروء: ' + e.message); }
  }

  tick('before guard');
/* ---- بنك امتحن نفسك: عدد لكل مادة + توزيع الخانة الصح + كل سؤال ٤ اختيارات ---- */
  let embTotal = 0, embSlot = { 0: 0, 1: 0, 2: 0, 3: 0 };
  const embDir = path.join(OUT, 'data', 'term2');
  const embCodes = HIDDEN.emtehen2 ? [] : (fs.existsSync(embDir) ? fs.readdirSync(embDir).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '')) : []);
  if (!HIDDEN.emtehen2 && !embCodes.length) bad.push('بنك الأسئلة الجديد: مفيش أي ملف في dist/data/emtehen');
  const embIds = new Set();
  for (const code of embCodes) {
    const fp = path.join(embDir, code + '.json');
    const want = null;
    if (!fs.existsSync(fp)) { bad.push('بنك الأسئلة: مفيش ملف ' + code); continue; }
    let d;
    try { d = JSON.parse(fs.readFileSync(fp, 'utf8')); } catch (e) { bad.push('بنك ' + code + ' مش مقروء'); continue; }
    let n = 0, slot = { 0: 0, 1: 0, 2: 0, 3: 0 };
    for (const g of (d.groups || [])) {
      if (!g.q || !g.q.length) { bad.push('بنك ' + code + ': درس فاضي ' + (g.title || '?')); continue; }
      for (const q of g.q) {
        n++;
        if (!Array.isArray(q[2]) || q[2].length !== 4) bad.push('بنك ' + code + ': سؤال مش ٤ اختيارات ' + q[0]);
        else if (new Set(q[2]).size !== 4) bad.push('بنك ' + code + ': خيارات مكررة ' + q[0]);
        if (!(q[3] >= 0 && q[3] <= 3)) bad.push('بنك ' + code + ': index غلط ' + q[0]);
        else slot[q[3]]++;
      }
      if (g.q.length >= 8 && Math.max(...Object.values(slot)) / g.q.length > 0.6) bad.push('بنك ' + code + ': درس كله خانة واحدة ' + (g.title || '?'));
      slot = { 0: 0, 1: 0, 2: 0, 3: 0 };
    }
    if (want !== null && n !== want) bad.push('بنك ' + code + ': ' + n + ' سؤال ≠ ' + want);
    if (n !== (d.total || 0)) bad.push('بنك ' + code + ': total في الملف ' + (d.total || 0) + ' ≠ الأسئلة ' + n);
    for (const g of (d.groups || [])) for (const q of g.q) {
      if (embIds.has(q[0])) bad.push('بنك ' + code + ': معرّف مكرر ' + q[0]);
      embIds.add(q[0]);
    }
    embTotal += n;
    for (const g of (d.groups || [])) for (const q of g.q) embSlot[q[3]]++;
  }
  if (gameQ >= 0) {
    if (!HIDDEN.emtehen2 && gameQ !== embTotal) bad.push('بنك اللعبة ' + gameQ + ' سؤال ≠ بنك الأسئلة ' + embTotal);
    if (HIDDEN.emtehen2 && gameQ !== 0) bad.push('بنك اللعبة فيه أسئلة رغم إن المصدر مخفي');
  }
  if (!HIDDEN.emtehen2 && embTotal < GUARD.embTotal) bad.push('بنك الأسئلة الجديد: ' + embTotal + ' < ' + GUARD.embTotal);
  if (!HIDDEN.emtehen2) for (const k of [0, 1, 2, 3]) {
    const pct = embTotal ? embSlot[k] * 100 / embTotal : 0;
    if (pct < 22 || pct > 28) bad.push('توزيع الخانة ' + k + ': ' + pct.toFixed(1) + '٪ خارج ٢٥±٣');
  }
  if (!HIDDEN.exams && !HIDDEN.emtehen2) {
    let exQ = 0, exFiles = 0;
    for (const code of embCodes) {
      const fp2 = path.join(OUT_DATA, 'exams-' + code + '.json');
      if (!fs.existsSync(fp2)) { bad.push('امتحانات ' + code + ': مفيش ملف'); continue; }
      try {
        const ex = JSON.parse(fs.readFileSync(fp2, 'utf8'));
        const le = (ex.lessonExams || []), ue = (ex.unitExams || []), te = (ex.termExams || []), fe = (ex.finalExam || {}).questions || [];
        if (!le.length) bad.push('امتحانات ' + code + ': مفيش امتحان درس');
        for (const e of le.concat(ue, te)) if (!e.questions || !e.questions.length) bad.push('امتحانات ' + code + ': امتحان فاضي ' + e.id);
        if (!fe.length) bad.push('امتحانات ' + code + ': مفيش نهائي');
        exQ += le.reduce((a, e) => a + e.questions.length, 0) + ue.reduce((a, e) => a + e.questions.length, 0) + te.reduce((a, e) => a + e.questions.length, 0) + fe.length;
        exFiles++;
      } catch (e) { bad.push('امتحانات ' + code + ' مش مقروءة'); }
    }
    if (!exQ) bad.push('امتحانات: صفر سؤال');
    console.log('امتحانات: ' + exFiles + ' مادة · ' + exQ + ' سؤال');
  }
  if (!HIDDEN.emtehen2) console.log('البنك الجديد: ' + embTotal + ' سؤال · توزيع ' + JSON.stringify(embSlot));

  console.log(`حرس: ${files.length} درس (${pagesN} صفحات + ${textN} نص) · ${questions} سؤال · ${bankN} سؤال بنك · ${mp3} mp3 · ${imgs} صورة · ${subjects} مادة · ${kb(html)}`);
  if (bad.length) {
    console.error('');
    console.error('✗✗ البناء اتوقف: المخرجات مش مطابقة.');
    for (const b of bad) console.error('   • ' + b);
    console.error('   dist القديم ما اتلمسش، و BUILD-STAMP ما اتكتبش.');
    process.exit(1);
  }
}
guardOrDie();

/* نسخة خفيفة للـAPK: index.html + sw.js + manifest + فهارس المواد بس.
   الدروس والصور والصوت بيتحمّلوا من CONTENT_BASE وقت التشغيل وبيتخزّنوا في IndexedDB. */
function writeSlim() {
  const slim = path.join(ROOT, 'dist.slim');
  fs.rmSync(slim, { recursive: true, force: true });
  fs.mkdirSync(path.join(slim, 'data'), { recursive: true });
  for (const f of ['index.html', 'sw.js']) {
    const src = path.join(OUT, f);
    if (!fs.existsSync(src)) throw new Error('ناقص في البناء: ' + f);
    fs.copyFileSync(src, path.join(slim, f));
  }
  const dataDir = path.join(OUT, 'data');
  const keep = fs.readdirSync(dataDir).filter((f) => f === 'manifest.json' || /^subject-.*[.]json$/.test(f));
  if (keep.indexOf('manifest.json') < 0) throw new Error('manifest.json مش موجود في البناء');
  for (const f of keep) fs.copyFileSync(path.join(dataDir, f), path.join(slim, 'data', f));
  const man = JSON.parse(fs.readFileSync(path.join(dataDir, 'manifest.json'), 'utf8'));
  console.log('✓ dist.slim: ' + keep.length + ' ملف · ' + man.counts.totalLessons + ' درس في الفهرس');
}
writeSlim();

/* التبديل: dist.new → dist (آخر خطوة، بعد ما كل حاجة عدّت) */
if (process.env.TX_NOSWAP) { console.log('OUT=' + OUT); console.log('✓ البناء خلص من غير swap (TX_NOSWAP)'); process.exit(0); }
const FINAL = path.join(ROOT, 'dist');
if (!fs.existsSync(FINAL)) {
  const t = fs.readdirSync(ROOT).filter(f => f.startsWith('.trash-')).sort().pop();
  if (t) { fs.renameSync(path.join(ROOT, t), FINAL); console.log('استرجعت dist من ' + t); }
}
const TRASH = path.join(ROOT, '.trash-' + Date.now());
if (fs.existsSync(FINAL)) fs.renameSync(FINAL, TRASH);
fs.renameSync(OUT, FINAL);
if (fs.existsSync(TRASH)) { try { execSync('nohup rm -rf ' + JSON.stringify(TRASH) + ' >/dev/null 2>&1 &', { stdio: 'ignore' }); } catch (e) {} }
try { execSync('nohup sh -c ' + JSON.stringify("find " + ROOT + " -maxdepth 1 -name 'dist.new.*' ! -name 'dist.new." + STAMP + "' -exec rm -rf {} +") + ' >/dev/null 2>&1 &', { stdio: 'ignore' }); } catch (e) {}
tick('swap done');
console.log('✓ dist اتبدّل من بناء كامل');

console.log('index.html', kb(html), '| lessons', '| audio files', audioFiles, '| dur lessons', Object.keys(TX_DUR).join(',') , '| js', jsFiles.join(','));
