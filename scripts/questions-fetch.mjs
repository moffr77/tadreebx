// questions-fetch.mjs — بينزّل بنك أسئلة البوت على الديسك (فهرس + ملف كل درس) ويتحقق من الهاش.
// الاستخدام: node scripts/questions-fetch.mjs <base-url> <out-dir>
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const base = String(process.argv[2] || '').replace(/\/+$/, '');
const out = process.argv[3];
if (!base || !out) { console.error('الاستخدام: node scripts/questions-fetch.mjs <base-url> <out-dir>'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const get = async (u) => {
  const r = await fetch(u);
  if (!r.ok) throw new Error(u + ' → HTTP ' + r.status);
  return Buffer.from(await r.arrayBuffer());
};
const idxBuf = await get(base + '/index.json');
const idx = JSON.parse(idxBuf.toString('utf8'));
fs.writeFileSync(path.join(out, 'index.json'), idxBuf);
const list = idx.lessons || idx.items || idx;
const items = Array.isArray(list) ? list : Object.keys(list).map((id) => ({ lessonId: id }));
let ok = 0, bad = 0, bytes = 0;
const fail = [];
const queue = items.slice();
async function worker() {
  while (queue.length) {
    const it = queue.shift();
    const id = it.lessonId || it.id || it.lid;
    try {
      const buf = await get(base + '/' + encodeURIComponent(id) + '.json');
      if (it.sha256 && sha(buf).toLowerCase() !== String(it.sha256).toLowerCase()) throw new Error('هاش مش مطابق');
      fs.writeFileSync(path.join(out, id + '.json'), buf);
      bytes += buf.length; ok++;
    } catch (e) { bad++; fail.push(id + ': ' + e.message); }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
console.log('نزل ' + ok + ' ملف · ' + (bytes / 1048576).toFixed(1) + ' ميجا · فشل ' + bad);
if (bad) { console.error('فشل: ' + fail.slice(0, 5).join(' · ')); process.exit(1); }
if (ok !== items.length) { console.error('العدد مش مطابق: ' + ok + ' ≠ ' + items.length); process.exit(1); }
