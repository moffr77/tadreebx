# TadreebX — كود التطبيق (نسخة المصدر)

## إيه ده
ده مشروع بناء التطبيق: مصدر واحد (src/) بيتجمّع في **ملف واحد** `index.html`
مستقل بالكامل (HTML + CSS + JS + المحتوى + الخطوط base64) — مفيش bundler
ومفيش node_modules مطلوبة.

## البناء
```
cd tadreebx-app
node build.mjs
# الناتج: dist/index.html
```

## الملفات
- `src/data.base.js` — المسارات والمواد والأيقونات الأساسية (D.paths / D.subjects).
- `src/data.extra.js` — بيانات إضافية (أسئلة «اسأل» وغيرها).
- `src/data.lessons2.js` — **الدروس**: `window.TX_DATA.lessons` (مولّد آليًا، مش مكتوب بالإيد).
- `src/durations.merged.json` — مدد الصوت الحقيقية لكل خطوة سبورة بالمللي ثانية.
- `src/app.css`, `src/app2.css`, `src/board.css` — ستايلات التطبيق.
- `src/js/00-core.js` … `99-boot.js` — التطبيق مقسّم ملفات بالترتيب الأبجدي (build بيجمعهم بالترتيب ده).
  - `31-board.js` = محرّك السبورة (طباشير + كتابة متزامنة مع الصوت).
- `build.mjs` — بيقرا `src/` + `tadreebx/fonts` + `tadreebx/icons` ويكتب `dist/index.html`.
- `tools/gen-lessons.py` — السكربت اللي بيولّد `src/data.lessons2.js` من ملفات دروس JSON.

## شكل درس (اللي الـloader بيدخله)
```js
{
  id, subject, title, book, unit, ref, minutes, source,
  intro: "…",
  sections: [{ h: "عنوان", p: ["فقرة", "فقرة"] }],
  board: { title, steps: [{ n, say: "نص الشرح المنطوق", draw: [{ op, … }] }] },
  quiz: [{ q, options: [4], a, why }],
  asks: [...]
}
```
`draw[].op` ∈ `rect | circle | line | arrow | wave | path | text` وإحداثياتها نسب ٠..١.

## ملاحظات مهمة
- التطبيق بيقرا الدروس من `window.TX_DATA.lessons` — أي loader جديد لازم يوفّر نفس الشكل.
- الصوت ملفات خارجية: `./audio/<lessonId>/<n>.mp3`، والمدد من `window.TX_DUR`.
- ممنوع أي صور أو خطوط خارجية: الخطوط base64 جوه الملف، والرسم SVG/CSS.
