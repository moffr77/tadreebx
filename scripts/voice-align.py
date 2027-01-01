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

SUB_COST = float(os.environ.get('VA_SUB','2.0'))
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
            sub = prev[j - 1] + (0.0 if rw == hyp[j - 1] else SUB_COST)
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
    starts = {}
    for k, (w, si) in enumerate(ref):
        if match[k] is not None:
            ends[si] = max(ends.get(si, -1), match[k])
            if si not in starts: starts[si] = match[k]
    return ends, starts, ref, match, n, m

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
    cache = os.path.join(outdir, '_words.json')
    if os.path.exists(cache) and '--fresh' not in sys.argv:
        _c = json.load(open(cache, encoding='utf-8')); hyp = _c['hyp']; times = [tuple(x) for x in _c['times']]
        print('(من الكاش) كلمات:', len(hyp)); T0 = 0
    else:
      m = WhisperModel(os.environ.get('VA_MODEL','small'), device='cpu', compute_type='int8')
      T0 = float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',audio],
                              capture_output=True, text=True).stdout.strip())
    # تفريغ على أجزاء (الدروس الطويلة بتعدي مهلة التشغيل) مع إزاحة زمنية
    CH = float(os.environ.get('VA_CH','100000'))
    if not (os.path.exists(cache) and '--fresh' not in sys.argv):
        hyp, times = [], []
    off = 0.0
    tmp = os.path.join(outdir, '_chunk.wav')
    ci = 0
    while off < T0 - 1:
        part = os.path.join(outdir, f'_part{ci}.json')
        if os.path.exists(part):
            _p = json.load(open(part, encoding='utf-8'))
            hyp.extend(_p['hyp']); times.extend([tuple(x) for x in _p['times']])
        else:
            subprocess.run(['ffmpeg','-y','-loglevel','error','-ss',f'{off:.2f}','-t',f'{CH:.2f}','-i',audio,
                            '-ar','16000','-ac','1',tmp], check=True)
            segs, _ = m.transcribe(tmp, language='ar', beam_size=1, vad_filter=False, word_timestamps=True)
            ph, pt = [], []
            for s in segs:
                for w in (s.words or []):
                    for t in words_of(w.word):
                        ph.append(t); pt.append((w.start + off, w.end + off))
            json.dump({'hyp': ph, 'times': pt}, open(part, 'w', encoding='utf-8'), ensure_ascii=False)
            hyp.extend(ph); times.extend(pt)
        off += CH; ci += 1
    if os.path.exists(tmp): os.remove(tmp)
    if not hyp: print('✗ التفريغ فاضي'); return 4
    json.dump({'hyp': hyp, 'times': times}, open(os.path.join(outdir, '_words.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    ends, starts, ref, match, nref, nhyp = align(steps, hyp)
    T = subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',audio],
                       capture_output=True, text=True).stdout.strip()
    T = float(T)
    cuts = []
    ranges, k = [], 0
    for s_ in steps:
        L = len(words_of(s_['say'])); ranges.append((k, k + L)); k += L
    NREF = k
    anchored = [match[x] is not None for x in range(NREF)]

    def anchor_before(x):
        """آخر كلمة مرجع مطابقة قبل الفهرس x"""
        for y in range(min(x, NREF) - 1, -1, -1):
            if anchored[y]: return y
        return None

    def anchor_after(x):
        for y in range(max(0, x), NREF):
            if anchored[y]: return y
        return None

    for i in range(len(steps) - 1):
        a_ref = anchor_before(ranges[i][1])          # آخر مرساة في الخطوة i أو قبلها
        b_ref = anchor_after(ranges[i + 1][0])       # أول مرساة في الخطوة i+1 أو بعدها
        tA = times[match[a_ref]][1] if a_ref is not None else 0.0
        tB = times[match[b_ref]][0] if b_ref is not None else T
        # كلمات مرجع غير مطابقة بين المرساتين: ذيل الخطوة i ورأس الخطوة i+1
        lo_r = (a_ref + 1) if a_ref is not None else 0
        hi_r = b_ref if b_ref is not None else NREF
        tail_n = sum(1 for y in range(lo_r, min(hi_r, ranges[i][1])) if not anchored[y])
        head_n = sum(1 for y in range(max(lo_r, ranges[i + 1][0]), hi_r) if not anchored[y])
        span = max(0.0, tB - tA)
        if tail_n + head_n > 0:
            c = tA + span * tail_n / (tail_n + head_n)
        else:
            c = tA + span * 0.5
        cuts.append(round(min(max(c, tA), tB), 3))
    # قص — أي حد فشل تقديره بيتحسب بالتناسب من الجيران (مش بيتشال، وإلا كل الخطوات بعده تزحف)
    cuts_fixed = list(cuts)
    for i, c in enumerate(cuts_fixed):
        if c is not None: continue
        prev = next((cuts_fixed[j] for j in range(i - 1, -1, -1) if cuts_fixed[j] is not None), 0.0)
        nxt = next((cuts_fixed[j] for j in range(i + 1, len(cuts_fixed)) if cuts_fixed[j] is not None), T)
        # نسبة الحروف بين الحدين
        a_i = sum(len(x['say']) for x in steps[:i + 1])
        b_i = sum(len(x['say']) for x in steps[:i + 2])
        span_a = sum(len(x['say']) for x in steps)
        frac = (a_i / span_a)
        cuts_fixed[i] = round(prev + (nxt - prev) * 0.5, 3)
    cuts = cuts_fixed
    # ضمان إن كل خطوة ليها مدة معقولة — حد متساوٍ أو مقلوب بيخفّي خطوة كاملة من الملفات
    MINLEN = float(os.environ.get('VA_MIN', '0.6'))
    n = len(cuts)
    for i in range(n):
        lo = (cuts[i - 1] if i > 0 else 0.0) + MINLEN
        if cuts[i] < lo: cuts[i] = round(lo, 3)
    for i in range(n - 1, -1, -1):
        hi = (cuts[i + 1] if i + 1 < n else T) - MINLEN
        if cuts[i] > hi: cuts[i] = round(hi, 3)
    # إصلاح: خطوة اتقصّت أقصر بكتير من نصها (غلطة محاذاة) بتاخد وقت من جيرانها
    chars = [max(1, len(s_['say'])) for s_ in steps]
    rate = T / max(1, sum(chars))
    exp = [c * rate for c in chars]
    b = [0.0] + cuts + [T]
    for _ in range(4):
        for i in range(len(steps)):
            want = exp[i]; dur = b[i + 1] - b[i]
            if dur >= 0.6 * want: continue
            need = 0.6 * want - dur
            tp = tn = 0.0
            if i > 0:
                slack = (b[i] - b[i - 1]) - 0.6 * exp[i - 1]
                tp = min(need / 2, max(0.0, slack))
            if i + 1 < len(steps):
                slack = (b[i + 2] - b[i + 1]) - 0.6 * exp[i + 1]
                tn = min(need / 2, max(0.0, slack))
            b[i] -= tp; b[i + 1] += tn
    cuts = [round(x, 3) for x in b[1:-1]]
    bounds = b
    made = 0
    for i, s in enumerate(steps):
        if i < len(bounds) - 1:
            a, b = bounds[i], bounds[i + 1]
            if b - a < 0.2:
                print('✗ خطوة %s مدة %.2f ث — وقفت' % (s['n'], b - a), file=sys.stderr); return 5
            subprocess.run(['ffmpeg','-y','-loglevel','error','-ss',f'{a:.3f}','-to',f'{b:.3f}','-i',audio,'-c','copy',
                            os.path.join(outdir, f"{os.path.basename(audio).split('.')[0]}_{s['n']}.mp3")], check=True)
            made += 1
    # نص كل خطوة من كلمات التفريغ نفسها (بدون إعادة تفريغ)
    step_txt = {}
    for i, s in enumerate(steps):
        a = bounds[i] if i < len(bounds) else T
        b = bounds[i + 1] if i + 1 < len(bounds) else T
        idx = [k for k, (st_, en_) in enumerate(times) if st_ >= a - 0.25 and en_ <= b + 0.25]
        if idx:
            step_txt[i] = ' '.join(hyp[k] for k in idx)
    json.dump({'steps': steps, 'bounds': bounds, 'transcript': step_txt},
              open(os.path.join(outdir, '_steps_tx.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    missing = sum(1 for c in cuts if c is None)
    print(json.dumps({'audio_sec': round(T,1), 'steps': len(steps), 'words_ref': nref, 'words_hyp': nhyp,
                      'cuts': len([c for c in cuts if c]), 'cuts_failed': missing, 'files': made}, ensure_ascii=False))

if __name__ == '__main__':
    sys.exit(main())
