import fs from 'fs'; import path from 'path';
const PKG='/downloads/tx/export/pkg_full';
const PAGENO=/^[٠-٩\d\s\-–—.]+$/;
const FOOT=/^(الفصل الدراسي|الترم|البكالوريا المهنية|وزارة التربية|كتاب الطالب|كتاب التقييمات|المحاسبة|الرياضيات|الفيزياء|الكيمياء|الأحياء|اللغة العربية|التاريخ|علم النفس|البرمجة|إدارة الأعمال)\b/;
const ENDNUM=/[٠-٩\d]{1,4}\s*$/;
let touched=0, removed=0; const rep=[];
for (const f of fs.readdirSync(PKG).filter(x=>/^lesson-.*[.]json$/.test(x))) {
  const fp=path.join(PKG,f); const L=JSON.parse(fs.readFileSync(fp,'utf8'));
  let n=0;
  for (const sec of (L.text||[])) {
    const arr=sec.p; if (!Array.isArray(arr) || arr.length<2) continue;
    while (arr.length>1) {
      const last=String(arr[arr.length-1]).trim();
      const isPage=PAGENO.test(last) || (ENDNUM.test(last) && last.length<=6);
      const isFoot=FOOT.test(last) && last.length<=45 && !/[.؟!]/.test(last);
      const isBare=last.length<=45 && ENDNUM.test(last) && !/[.؟!]/.test(last);
      if (isPage||isFoot||isBare) { arr.pop(); n++; if(n>=3) break; } else break;
    }
  }
  if (n) { touched++; removed+=n; rep.push([L.id,n]); fs.writeFileSync(fp, JSON.stringify(L,null,1),'utf8'); }
}
console.log('دروس اتنضفت',touched,'| سطور اتشالت',removed);
console.log(JSON.stringify(rep.slice(0,20)));
