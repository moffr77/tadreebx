#!/usr/bin/env python3
"""يركّب صوت الخطوات في المشروع: <src>/<lesson>_<n>.mp3 → audio-src/<lesson>/<n>.mp3
ويحدّث audio-src/durations.json و src/durations.merged.json.
الاستخدام: voice-ingest.py <dir> [--apply]   (بدون --apply = معاينة بس)"""
import sys, os, json, subprocess, shutil, re, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_SRC = os.path.join(ROOT, 'audio-src')
DUR_A = os.path.join(AUDIO_SRC, 'durations.json')
DUR_M = os.path.join(ROOT, 'src', 'durations.merged.json')

def dur_ms(p):
    out = subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',p],
                         capture_output=True, text=True).stdout.strip()
    return int(round(float(out) * 1000))

def main():
    if len(sys.argv) < 2:
        print(__doc__); return 2
    src = sys.argv[1]; apply = '--apply' in sys.argv
    files = sorted(glob.glob(os.path.join(src, '*.mp3')))
    plan = []
    for f in files:
        m = re.match(r'^([A-Za-z0-9\-]+)_(\d+)\.mp3$', os.path.basename(f))
        if not m:
            print('✗ اسم مش متوقع:', os.path.basename(f)); return 3
        lid, n = m.group(1), m.group(2)
        plan.append((f, lid, n, dur_ms(f)))
    if not plan:
        print('✗ مفيش ملفات في', src); return 3
    by = {}
    for _, lid, n, d in plan: by.setdefault(lid, {})[n] = d
    print(f'ملفات: {len(plan)} · دروس: {len(by)}')
    for lid, d in sorted(by.items()):
        print(f'  {lid:14} {len(d):3} خطوة · {sum(d.values())/1000:.1f} ث')
    if not apply:
        print('معاينة بس — زوّد --apply للتركيب'); return 0
    dm = json.load(open(DUR_M, encoding='utf-8'))
    da = json.load(open(DUR_A, encoding='utf-8')) if os.path.exists(DUR_A) else {}
    for f, lid, n, d in plan:
        dst = os.path.join(AUDIO_SRC, lid); os.makedirs(dst, exist_ok=True)
        shutil.copy2(f, os.path.join(dst, n + '.mp3'))
        dm.setdefault(lid, {})[n] = d
        da.setdefault(lid, {})[n] = d
    json.dump(dm, open(DUR_M,'w',encoding='utf-8'), ensure_ascii=False, separators=(',',':'))
    json.dump(da, open(DUR_A,'w',encoding='utf-8'), ensure_ascii=False, separators=(',',':'))
    total = sum(len(x) for x in dm.values())
    print(f'✓ اتركّب {len(plan)} ملف · إجمالي الدروس {len(dm)} · إجمالي الخطوات {total}')
    return 0

if __name__ == '__main__':
    sys.exit(main())
