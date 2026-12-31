// questions-sync.mjs — بيجيب بنك الأسئلة من البوت وقت البناء ويدمجه في ملفات الدروس.
// مصدر واحد للحقيقة: البوت بيصدّر data/questions/index.json + data/questions/<lessonId>.json
// والقاعدة: لو أي جلب فشل أو العدد مش مطابق — البناء يفشل، مفيش نسخة ناقصة بتعدّي.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const fail = (msg) => { throw new Error('سحب أسئلة البوت فشل: ' + msg); };

function normalizeIndex(raw) {
  // بيقبل: مصفوفة ids · مصفوفة كائنات فيها id · {lessons:[...]} · {lessons:{id:count}}
  let list = raw;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    list = raw.lessons || raw.items || raw.ids || null;
  }
  if (!list) fail('index.json مش فيه قايمة دروس');
  if (Array.isArray(list)) {
    return list.map((x) => (typeof x === 'string' ? { id: x } : {
      id: x && (x.id || x.lessonId || x.lid),
      count: x && x.count,
      hash: x && (x.sha256 || x.hash),
      subject: x && x.subject,
      lesson: x && x.lesson,
      appLessonId: x && (x.appLessonId || x.app_lesson_id || '')
    })).filter((x) => x.id);
  }
  if (typeof list === 'object') return Object.keys(list).map((id) => ({ id, count: list[id] }));
  fail('شكل index.json مش معروف');
}

function normalizeQuestions(raw) {
  const arr = Array.isArray(raw) ? raw : (raw && (raw.questions || raw.qs || raw.items)) || null;
  if (!Array.isArray(arr)) fail('ملف الدرس مش فيه مصفوفة أسئلة');
  return arr.map((q, i) => {
    const options = Array.isArray(q.options) ? q.options : (Array.isArray(q.choices) ? q.choices : (Array.isArray(q.answers) ? q.answers : null));
    if (!options) fail('سؤال بدون اختيارات (#" + i + ")');
    return {
      qid: q.qid || q.id || null,
      q: String(q.stem || q.q || q.question || '').trim(),
      options: options.map((x) => String(x).trim()),
      a: typeof q.a === 'number' ? q.a : (typeof q.answer === 'number' ? q.answer : null),
      why: String(q.why || q.explain || q.explanation || ''),
      chunk: q.chunk || (q.page ? { page: q.page, chunk: q.chunkId || null } : null),
      verified: true
    };
  });
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
async function getJson(url, expectHash) {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) fail(url + ' → HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (expectHash) {
    const got = sha256(buf);
    if (got.toLowerCase() !== String(expectHash).toLowerCase()) fail(url + ' → الهاش مش مطابق (' + got.slice(0, 12) + ' ≠ ' + String(expectHash).slice(0, 12) + ')');
  }
  try { return JSON.parse(buf.toString('utf8')); } catch (e) { fail(url + ' → مش JSON صالح'); }
}

export async function syncQuestions({ url, dir, dataDir, log = console.log }) {
  const base = url ? String(url).replace(/\/+$/, '') : '';
  const local = dir && fs.existsSync(path.join(dir, 'index.json'));
  if (!local && !base) fail('مفيش مصدر: TX_QUESTIONS_URL أو TX_QUESTIONS_DIR');
  log('أسئلة البوت: ' + (local ? ('من الديسك ' + dir) : ('بجيب ' + base + '/index.json')));
  const readLocal = (name) => {
    const fp = path.join(dir, name);
    if (!fs.existsSync(fp)) fail('ملف مش موجود: ' + fp);
    const buf = fs.readFileSync(fp);
    try { return JSON.parse(buf.toString('utf8')); } catch (e) { fail(fp + ' → مش JSON صالح'); }
  };
  const index = normalizeIndex(local ? readLocal('index.json') : await getJson(base + '/index.json'));
  if (!index.length) fail('index.json فاضي — مفيش دروس');

  const fetched = [];
  const missing = [];
  const queue = index.slice();
  async function worker() {
    while (queue.length) {
      const item = queue.shift();
      try {
        const raw = local ? readLocal(String(item.id) + '.json')
                          : await getJson(base + '/' + encodeURIComponent(item.id) + '.json', item.hash);
        const exps = (raw && Array.isArray(raw.explanations) ? raw.explanations : [])
          .filter((e) => e && String(e.text || '').trim())
          .map((e) => ({ kind: String(e.kind || '').trim(), text: String(e.text).trim(), page: e.page == null ? null : e.page, quote: String(e.quote || '').trim() }));
        fetched.push({ id: item.id, qs: normalizeQuestions(raw), meta: item, exps });
      } catch (e) {
        missing.push(item.id + ' (' + e.message + ')');
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  if (missing.length) fail('دروس فشل جلبها: ' + missing.slice(0, 8).join(' · ') + (missing.length > 8 ? ' … +' + (missing.length - 8) : ''));
  if (fetched.length !== index.length) fail('عدد الدروس اللي اتجابت ' + fetched.length + ' ≠ عدد دروس الفهرس ' + index.length);

  // دمج في ملفات الدروس المحلية — المطابقة بالعنوان داخل نفس المادة
  // (معرّفات البوت أرقام، ومعرّفات التطبيق سلاجات، فمفيش مطابقة بالـid)
  const files = fs.readdirSync(dataDir).filter((f) => /^lesson-.*[.]json$/.test(f));
  const byId = new Map(files.map((f) => [f.replace(/^lesson-/, '').replace(/[.]json$/, ''), path.join(dataDir, f)]));
  const norm = (x) => String(x || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/^[\d\s\-–_.]+/, '')
    .replace(/[^\w\u0600-\u06FF]+/g, ' ')
    .replace(/\s+/g, ' ').trim().toLowerCase();
  const SUBJ = { 'الفيزياء': 'physics', 'الكيمياء': 'chemistry', 'الأحياء': 'biology', 'الاحياء': 'biology',
    'اللغة العربية': 'arabic', 'الرياضيات': 'math', 'التاريخ': 'history', 'اللغة الأجنبية الأولى': 'english',
    'اللغة الأجنبية الثانية': 'lang2', 'البرمجة والذكاء الاصطناعي': 'coding', 'المحاسبة': 'accounting',
    'إدارة الأعمال': 'business', 'ادارة الاعمال': 'business', 'علم النفس': 'psych',
    /* الأسماء المختصرة اللي البوت بيستخدمها في الفهرس */
    'إنجليزي': 'english', 'انجليزي': 'english', 'تاريخ': 'history', 'برمجة': 'coding',
    'إدارة أعمال': 'business', 'ادارة اعمال': 'business', 'story': 'arabic', 'قصص': 'arabic',
    'الأحياء': 'biology', 'الاحياء': 'biology' };
  /* خريطة صارمة: (كود المادة + الترم + العنوان الموحّد) → معرّف الدرس.
     بنقراها من فهرس المواد (subject-*.json) لأنه فيه المادة والترم والعنوان مع بعض. */
  const titleMap = new Map();
  const noTerm = new Map();   /* كود المادة + العنوان الموحّد (لما البوت ميبعتش الترم) */
  const dupKeys = new Set();
  for (const f of fs.readdirSync(dataDir).filter((x) => /^subject-.*[.]json$/.test(x))) {
    let sj; try { sj = JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8')); } catch (e) { continue; }
    const code = sj.code || '';
    for (const l of (sj.lessons || [])) {
      if (!byId.has(l.id)) continue;
      const key = code + '|' + (l.term == null ? '' : l.term) + '|' + norm(l.title);
      if (titleMap.has(key) && titleMap.get(key) !== l.id) dupKeys.add(key);
      if (!titleMap.has(key)) titleMap.set(key, l.id);
      const k2 = code + '|' + norm(l.title);
      if (!noTerm.has(k2)) noTerm.set(k2, []);
      if (noTerm.get(k2).indexOf(l.id) < 0) noTerm.get(k2).push(l.id);
    }
  }
  /* ربط بالمحتوى: درس البنك (معرّفه من البوت) → درس التطبيق اللي بيغطي نفس الموضوع
     من الكتاب. اتحدد من عنوان الدرس + أول سطر في درس التطبيق (نفس الصفحات/الموضوع). */
  const ALIAS = {
    '1764': 'math-1202', /* القيمتان العظمى والصغرى للدوال المثلثية */
    '1765': 'math-1000', /* المعادلات المثلثية ← حلّ المعادلات والمتباينات المثلثية */
    '1766': 'math-1203', /* قوانين الأسس الصحيحة */
    '1767': 'math-1151', /* الزاوية في الوضع القياسي */
    '1768': 'math-999-1', /* خواص الدوال المثلثية */
    '1769': 'math-1201', /* المتطابقات المثلثية الأساسية */
    '1780': 'math-1204', /* الدوال الأسية */
    '1781': 'math-1006-1', /* الأسس واللوغاريتمات */
    '1782': 'math-1007', /* المعادلات اللوغاريتمية ← تطبيقات اللوغاريتمات */
    '1783': 'math-1152', /* متوسط التغير */
    '1784': 'math-1153', /* الاشتقاق باستخدام القوانين */
    '1785': 'math-1154', /* منحنى الدوال التكعيبية وقيمها العظمى */
    '1786': 'math-1001', /* التكامل غير المحدد */
    '1787': 'math-1003', /* التكامل المحدّد ومساحات المناطق */
    '1788': 'math-1005', /* المتغيرات العشوائية والتوزيعات الاحتمالية */
    '1789': 'math-1006-2', /* توقع عدة متغيرات عشوائية */
    '1857': 'math-977-2', /* البراهين الجبرية */
    '1858': 'math-980', /* المتتابعات */
    '1859': 'math-986' /* الأعداد المركبة والمعادلات */
  };
  let aliasLessons = 0, aliasQuestions = 0;
  let mergedLessons = 0, mergedQuestions = 0, unmatched = [], viaApp = 0, viaTitle = 0;
  let expLessons = 0, expBlocks = 0;
  for (const { id, qs, exps } of fetched) {
    const meta = (fetched.find((f) => f.id === id) || {}).meta || {};
    const code = SUBJ[meta.subject] || '';
    /* ١) appLessonId من البوت = الحقيقة */
    let target = '';
    const appId = String(meta.appLessonId || '').trim();
    if (appId && byId.has(appId)) { target = appId; viaApp++; }
    /* ٢) لو فاضي: مطابقة صارمة واحدة بس (مادة + ترم + عنوان موحّد) */
    if (!target) {
      const nt = norm(meta.lesson);
      const key = code + '|' + (meta.term == null ? '' : meta.term) + '|' + nt;
      const hit = titleMap.get(key);
      if (hit && !dupKeys.has(key)) { target = hit; viaTitle++; }
      else {
        const cands = noTerm.get(code + '|' + nt) || [];
        if (cands.length === 1) { target = cands[0]; viaTitle++; }
      }
    }
    if (!target) { unmatched.push(meta.subject + ' / ' + (meta.lesson || id)); continue; }
    const p = byId.get(target);
    if (!p) { unmatched.push(String(id)); continue; }
    const l = JSON.parse(fs.readFileSync(p, 'utf8'));
    /* الشرح العربي المتحقق — بيدخل الدرس نفسه، مش سؤال */
    if (exps && exps.length) {
      l.explanations = exps;
      fs.writeFileSync(p, JSON.stringify(l));
      expLessons++; expBlocks += exps.length;
    }
    const keep = qs.filter((q) => q.q && q.options.length === 4 && typeof q.a === 'number' && q.a >= 0 && q.a <= 3);
    if (!keep.length) continue;
    const merge = (file, lesson) => {
      const seen = new Set((lesson.quiz || []).map((q) => norm(q.q)));
      const add = keep.filter((q) => !seen.has(norm(q.q)));
      lesson.quiz = (lesson.quiz || []).concat(add);
      fs.writeFileSync(file, JSON.stringify(lesson));
      return add.length;
    };
    const added = merge(p, l);
    mergedLessons++; mergedQuestions += added;
    /* نسخة تانية للدرس اللي بيغطي نفس الموضوع بالمحتوى */
    const aliasId = ALIAS[String(id)];
    if (aliasId && aliasId !== target && byId.has(aliasId)) {
      const ap = byId.get(aliasId);
      const al = JSON.parse(fs.readFileSync(ap, 'utf8'));
      const a2 = merge(ap, al);
      if (a2) { aliasLessons++; aliasQuestions += a2; }
    }
  }
  if (unmatched.length) log('أسئلة البوت: ' + unmatched.length + ' درس في البوت مفيش له مقابل في التطبيق (مثال: ' + unmatched.slice(0, 3).join(' · ') + ')');

  log('أسئلة البوت: ' + mergedLessons + ' درس · ' + mergedQuestions + ' سؤال اتدموا (appLessonId ' + viaApp + ' · مطابقة عنوان ' + viaTitle + ')');
  if (expLessons) log('شرح متحقق: ' + expLessons + ' درس · ' + expBlocks + ' شرح');
  if (aliasLessons) log('ربط بالمحتوى: ' + aliasLessons + ' درس رياضيات · ' + aliasQuestions + ' سؤال (من دروس البنك لنفس الموضوع)');
  return { lessons: mergedLessons, questions: mergedQuestions, indexCount: index.length, unmatched: unmatched.length, viaApp, viaTitle, expLessons, expBlocks };
}
