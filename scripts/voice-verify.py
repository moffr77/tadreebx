#!/usr/bin/env python3
"""بوابة قبل التركيب: لكل درس، تتأكد إن
١) عدد ملفات mp3 = عدد خطوات البورد اللي ليها نص،
٢) كل خطوة طولها الصوتي متوافق مع طول نصها (حروف/ثانية داخل نطاق المعدل)،
٣) مفيش ملف أقصر من ١ ثانية.
الاستخدام: voice-verify.py <dir> [--min-cps X] [--max-cps Y] [--apply]
"""
import sys, os, glob, json, re, subprocess

def spoken(t):
    # الحروف اللي بتتنطق بس — المسافات والعلامات مش كلام
    return len(re.sub(r'[^\u0600-\u06FF]', '', t or ''))

def dur(p):
    o = subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',p],
                       capture_output=True, text=True).stdout.strip()
    try: return float(o)
    except Exception: return 0.0

def main():
    if len(sys.argv) < 2: print(__doc__); return 2
    d = sys.argv[1]
    lo = float(sys.argv[sys.argv.index('--min-cps')+1]) if '--min-cps' in sys.argv else 0.0
    hi = float(sys.argv[sys.argv.index('--max-cps')+1]) if '--max-cps' in sys.argv else 20.0
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    src = os.environ.get('TX_CONTENT', os.path.join(root, 'dist', 'data'))
    by = {}
    for f in sorted(glob.glob(os.path.join(d, '*.mp3'))):
        m = re.match(r'^([A-Za-z0-9\-]+)_(\d+)\.mp3$', os.path.basename(f))
        if not m: print('✗ اسم مش متوقع:', os.path.basename(f)); return 3
        by.setdefault(m.group(1), {})[int(m.group(2))] = f
    bad = 0
    for lid, files in sorted(by.items()):
        p = os.path.join(src, f'lesson-{lid}.json')
        if not os.path.exists(p): print(f'✗ {lid}: مفيش ملف الدرس'); bad += 1; continue
        L = json.load(open(p, encoding='utf-8'))
        steps = [s for s in (L.get('board') or {}).get('steps') or [] if (s.get('say') or '').strip()]
        want = {s['n']: s['say'] for s in steps}
        if len(files) != len(want):
            print(f'✗ {lid}: ملفات {len(files)} ≠ خطوات {len(want)}'); bad += 1; continue
        miss = [n for n in want if n not in files]
        if miss: print(f'✗ {lid}: خطوات بلا ملف {miss}'); bad += 1; continue
        for n, txt in sorted(want.items()):
            s = dur(files[n])
            if s < 1.0: print(f'✗ {lid} خطوة {n}: ملف {s:.1f} ث'); bad += 1; continue
            cps = spoken(txt) / s
            if cps > hi:
                print(f'✗ {lid} خطوة {n}: {spoken(txt)} حرف منطوق في {s:.1f} ث = {cps:.1f} حرف/ث — أسرع من {hi} ⇒ نص ناقص من الصوت'); bad += 1
            elif lo and cps < lo:
                print(f'⚠ {lid} خطوة {n}: {cps:.1f} حرف/ث — بطيء (تنبيه بس)')
    print('✓ كله عدّى' if not bad else f'✗ {bad} مشكلة — متتركّبش')
    return 0 if not bad else 4

if __name__ == '__main__':
    sys.exit(main())
