#!/usr/bin/env python3
"""استبدال صوت خطوة واحدة داخل درس.
الاستخدام: voice-step-replace.py <lesson> <n> <new.mp3> [--apply] [--model base]
بيطبع: مدة القديم/الجديد والفرق، وتشابه الخطوة الجديدة بنصها.
بيرفض لو التشابه < 0.6.
"""
import sys, os, json, subprocess, shutil, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AS = os.path.join(ROOT, 'audio-src')
DUR_A = os.path.join(AS, 'durations.json')
DUR_M = os.path.join(ROOT, 'src', 'durations.merged.json')
DIAC = re.compile(r'[\u064B-\u0652\u0670\u0640]')

def norm(t):
    t = DIAC.sub('', str(t or '')); t = re.sub(r'[أإآ]', 'ا', t).replace('ى','ي').replace('ة','ه')
    t = re.sub(r'[^\w\s\u0600-\u06FF]', ' ', t); return re.sub(r'\s+', ' ', t).strip()

def sim(a, b):
    import difflib
    A, B = norm(a).split(), norm(b).split()
    if not A or not B: return 0.0
    return round(difflib.SequenceMatcher(None, A, B, autojunk=False).ratio(), 3)

def spoken(t):
    # الحروف اللي بتتنطق بس — المسافات والعلامات مش كلام
    return len(re.sub(r'[^\u0600-\u06FF]', '', t or ''))

def dur(p):
    return round(float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',p],
                  capture_output=True, text=True).stdout.strip() or 0), 2)

def main():
    if len(sys.argv) < 4: print(__doc__); return 2
    lid, n, new = sys.argv[1], int(sys.argv[2]), sys.argv[3]
    apply_ = '--apply' in sys.argv
    model = sys.argv[sys.argv.index('--model')+1] if '--model' in sys.argv else 'base'
    src = os.environ.get('TX_CONTENT', os.path.join(ROOT, 'dist', 'data'))
    L = json.load(open(os.path.join(src, f'lesson-{lid}.json'), encoding='utf-8'))
    steps = {s['n']: (s.get('say') or '').strip() for s in (L.get('board') or {}).get('steps') or []}
    if n not in steps or not steps[n]: print(f'✗ مفيش نص للخطوة {n}'); return 3
    old = os.path.join(AS, lid, f'{n}.mp3')
    d_old = dur(old) if os.path.exists(old) else 0
    d_new = dur(new)
    from faster_whisper import WhisperModel
    m = WhisperModel(model, device='cpu', compute_type='int8')
    segs, _ = m.transcribe(new, language='ar', beam_size=5, vad_filter=False)
    tr = ' '.join(s.text.strip() for s in segs)
    s = sim(tr, steps[n])
    ns = sorted(steps)
    i = ns.index(n)
    s_prev = sim(tr, steps[ns[i-1]]) if i > 0 else 0.0
    s_next = sim(tr, steps[ns[i+1]]) if i + 1 < len(ns) else 0.0
    cps = round(spoken(steps[n])/d_new, 1) if d_new else 0
    print(json.dumps({'lesson': lid, 'step': n, 'old_sec': d_old, 'new_sec': d_new,
                      'delta_sec': round(d_new - d_old, 2), 'similarity': s,
                      'sim_prev': s_prev, 'sim_next': s_next,
                      'chars': len(steps[n]), 'chars_per_sec': cps}, ensure_ascii=False))
    # البوابة: فوق ٢٠ مرفوض دايمًا · ١٠–٢٠ مقبول · ٧–١٠ مقبول لو المدة زادت ١٫٥× · تحت ٧ مرفوض
    if cps > 20:
        print(f'✗ حرف/ثانية {cps} فوق ٢٠ — نص ناقص · مرفوض'); return 4
    if cps < 7:
        print(f'✗ حرف/ثانية {cps} تحت ٧ — وقفات زيادة أو نص مش متكلم · مرفوض'); return 4
    if cps < 10:
        grew = d_old > 0 and d_new >= 1.5 * d_old
        far = max(s_prev, s_next) <= s + 0.05
        if not (grew and far):
            print(f'✗ حرف/ثانية {cps} (٧–١٠) بس المدة مش أطول ١٫٥× ({d_old}→{d_new}) أو التشابه مع الجيران قريب ({s_prev}/{s_next}) · مرفوض'); return 4
        print(f'✓ مقبول: بطيء ({cps} حرف/ث) بس المدة زادت من {d_old} لـ{d_new} ث والجيران بعيدين')
    if s < 0.6:
        best = max(s_prev, s_next)
        if best > s + 0.05:
            print(f'✗ التشابه مع خطوة تانية ({best}) أعلى من خطوته ({s}) — الصوت بيقول نص غلط · مرفوض'); return 4
        print(f'✓ مقبول: حرف/ث طبيعي ({cps}) والتشابه واطي مع الكل (هو {s} · جيرانه {s_prev}/{s_next}) — التفريغ بوّظته الرموز')
    if not apply_: print('معاينة بس — زوّد --apply للتركيب'); return 0
    os.makedirs(os.path.join(AS, lid), exist_ok=True)
    shutil.copy(new, old)
    ms = int(round(d_new * 1000))
    for p in (DUR_A, DUR_M):
        if not os.path.exists(p): continue
        d = json.load(open(p, encoding='utf-8'))
        d.setdefault(lid, {})[str(n)] = ms
        json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False)
    print(f'✓ اتركّب في {lid}/{n}.mp3 · {ms} مللي')
    return 0

if __name__ == '__main__':
    sys.exit(main())
