#!/usr/bin/env python3
"""يقطّع صوت درس كامل على حدود الخطوات بمحاذاة الكلمات (word timestamps).
الاستخدام:
  voice-align.py <audio> <lessonId> <outdir>            # نص الخطوات من حزمة المحتوى
  voice-align.py <audio> --steps-json steps.json <out>  # [{"n":1,"say":"..."}, ...]
"""
import sys, os, json, re, subprocess

DIAC = re.compile(r'[\u064B-\u0652\u0670\u0640]')
def norm(t):
    t = DIAC.sub('', str(t or ''))
    t = re.sub(r'[أإآ]', 'ا', t).replace('ى', 'ي').replace('ة', 'ه')
    t = re.sub(r'[^\w\s\u0600-\u06FF]', ' ', t)
    return re.sub(r'\s+', ' ', t).strip()

def words_of(text):
    return [w for w in norm(text).split() if w]

def align(steps, hyp):
    """محاذاة تسلسلية بين كلمات الخطوات (مرجع) وكلمات التفريغ.
    بترجع فهرس كلمة التفريغ اللي عندها تنتهي كل خطوة."""
    ref = []
    for i, s in enumerate(steps):
        for w in words_of(s['say']):
            ref.append((w, i))
    n, m = len(ref), len(hyp)
    # Needleman-Wunsch بسيط (نطاق دروس قصيرة: آلاف الكلمات)
    import numpy as np
    INF = 1e9
    dp = np.full((n + 1, m + 1), INF, dtype=np.float32)
    bt = np.zeros((n + 1, m + 1), dtype=np.int8)
    dp[:, 0] = np.arange(n + 1) * 1.0
    dp[0, :] = np.arange(m + 1) * 1.0
    bt[:, 0] = 1; bt[0, :] = 2
    for i in range(1, n + 1):
        rw = ref[i - 1][0]
        row = dp[i]; prev = dp[i - 1]
        for j in range(1, m + 1):
            sub = prev[j - 1] + (0.0 if rw == hyp[j - 1] else 1.0)
            dele = prev[j] + 1.0
            ins = row[j - 1] + 1.0
            best = sub; b = 0
            if dele < best: best = dele; b = 1
            if ins < best: best = ins; b = 2
            row[j] = best; bt[i, j] = b
    # تتبع خلفي: لكل كلمة مرجع، كلمة التفريغ المقابلة (لو فيه)
    match = [None] * n
    i, j = n, m
    while i > 0 and j > 0:
        b = bt[i, j]
        if b == 0:
            if ref[i - 1][0] == hyp[j - 1]: match[i - 1] = j - 1
            i -= 1; j -= 1
        elif b == 1: i -= 1
        else: j -= 1
    ends = {}
    for k, (w, si) in enumerate(ref):
        if match[k] is not None:
            ends[si] = max(ends.get(si, -1), match[k])
    return ends, n, m

def main():
    import numpy  # noqa: F401  (تأكيد إن numpy موجود)
    from faster_whisper import WhisperModel
    if len(sys.argv) < 4:
        print(__doc__); return 2
    audio = sys.argv[1]
    if sys.argv[2] == '--steps-json':
        steps = json.load(open(sys.argv[3], encoding='utf-8')); outdir = sys.argv[4]
    else:
        lid = sys.argv[2]; outdir = sys.argv[3]
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        src = os.environ.get('TX_CONTENT', os.path.join(root, 'dist', 'data'))
        d = json.load(open(os.path.join(src, f'lesson-{lid}.json'), encoding='utf-8'))
        steps = [{'n': s.get('n'), 'say': (s.get('say') or '').strip()} for s in (d.get('board') or {}).get('steps') or []]
    steps = [s for s in steps if s['say']]
    if not steps: print('✗ مفيش خطوات'); return 3
    os.makedirs(outdir, exist_ok=True)
    m = WhisperModel('small', device='cpu', compute_type='int8')
    segs, info = m.transcribe(audio, language='ar', beam_size=1, vad_filter=False, word_timestamps=True)
    hyp, times = [], []
    for s in segs:
        for w in (s.words or []):
            for t in words_of(w.word):
                hyp.append(t); times.append((w.start, w.end))
    if not hyp: print('✗ التفريغ فاضي'); return 4
    ends, nref, nhyp = align(steps, hyp)
    T = subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',audio],
                       capture_output=True, text=True).stdout.strip()
    T = float(T)
    cuts = []
    for i, s in enumerate(steps[:-1]):
        j = ends.get(i)
        if j is None or j + 1 >= len(times): cuts.append(None); continue
        cuts.append(round((times[j][1] + times[j + 1][0]) / 2, 3))
    # قص
    bounds = [0.0] + [c for c in cuts if c is not None] + [T]
    made = 0
    for i, s in enumerate(steps):
        if i < len(bounds) - 1:
            a, b = bounds[i], bounds[i + 1]
            if b - a < 0.2: continue
            subprocess.run(['ffmpeg','-y','-loglevel','error','-ss',f'{a:.3f}','-to',f'{b:.3f}','-i',audio,'-c','copy',
                            os.path.join(outdir, f"{os.path.basename(audio).split('.')[0]}_{s['n']}.mp3")], check=True)
            made += 1
    missing = sum(1 for c in cuts if c is None)
    print(json.dumps({'audio_sec': round(T,1), 'steps': len(steps), 'words_ref': nref, 'words_hyp': nhyp,
                      'cuts': len([c for c in cuts if c]), 'cuts_failed': missing, 'files': made}, ensure_ascii=False))

if __name__ == '__main__':
    sys.exit(main())
