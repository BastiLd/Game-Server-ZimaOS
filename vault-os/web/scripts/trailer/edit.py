#!/usr/bin/env python3
"""Cuts the VAULT-OS trailers from the recorded shots, cards, music and effects.

Written by Claude Opus 5.5.
    python3 edit.py realistic|watercolor|pixel|all|combined [--work /tmp/tr]
    python3 edit.py measure <video.mp4> [...]
    python3 edit.py remaster <video.mp4> <audio.wav> <out.mp4>
    python3 edit.py selftest
`combined` cuts trailer 4 with all three themes. (Opus 5.5) `measure` runs ffmpeg's loudnorm
filter in analysis mode and prints integrated loudness (LUFS), true peak (dBTP) and LRA per
file with a PASS/FAIL check against the targets; the exit code is 1 when a file fails.
The master stage (gain to -14 LUFS, then a 4x oversampled limiter) runs on every build and
repeats until the finished MP4 meets the targets. `remaster` puts a new soundtrack through
it and copies the video stream unchanged; `selftest` runs it on a synthetic test tone.
Inputs (under --work): clips/<theme>/<shot>.mp4 (shots.mjs), music/<theme>.mp3, sfx/*.wav
(sfx.py). Cards are rendered on demand with cards.mjs. Output: out/<name>.mp4.
"""
import json
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
WEB = HERE.parent.parent
FPS = 30
SR = 44100
ARGS = sys.argv[1:]
WORK = Path(ARGS[ARGS.index('--work') + 1]) if '--work' in ARGS else Path('/tmp/tr')
FINAL_LEN = 48.0

# (Opus 5.5) Loudness targets, measured on the finished MP4 after AAC encoding.
TARGET_LUFS = -14.0
LUFS_TOLERANCE = 0.5
MAX_TRUE_PEAK = -1.0
# The limiter aims lower, because AAC can lift peaks by up to about 0.5 dB.
LIMIT_START = -1.5
MAX_PASSES = 6
MAX_LRA_SHIFT = 1.0

# Section starts measured on each track (louder part, peak, quiet tail).
THEMES = {
    'realistic': dict(label='Realistisch', A=16.0, B=32.0, C=41.0, flash='white@0.85', grade='vignette=PI/5,noise=alls=3:allf=t'),
    'watercolor': dict(label='Aquarell', A=13.37, B=30.02, C=40.0, flash='0xfff6e4@0.9', grade='eq=saturation=1.05'),
    'pixel': dict(label='Pixel', A=15.0, B=28.72, C=40.94, flash='0xffd23f@0.8', grade='null'),
}

# Sound events inside each shot, in shot time (s): (time, effect, gain dB).
def frames(start, count, step):
    return [(start + i * step) / FPS for i in range(count)]

CLIP_SFX = {
    'boot': [(0.4, 'key', -14), (0.55, 'boot', -16)],
    'login': [(t, 'key', -22) for t in frames(6, 9, 2) + frames(28, 10, 2) + frames(51, 6, 3)] + [(86 / FPS, 'click', -14)],
    'desktop': [(1.6, 'click', -14)],
    'tracker': [(1.7, 'click', -14)],
    'dna': [(t, 'key', -22) for t in frames(4, 5, 3)] + [(1.45, 'click', -14)],
    'archive': [(t, 'key', -22) for t in frames(6, 5, 3)] + [(0.8, 'key', -18), (0.85, 'whoosh', -20), (2.8, 'key', -18), (2.85, 'whoosh', -22)]
    + [(t, 'paper', -14) for t in (4.9, 6.0, 7.1, 8.2)],
    'replaygen': [(0.95, 'click', -14)],
    'xray': [(2.2, 'whoosh', -18)],
    'map': [(1.0, 'click', -14), (1.07, 'click', -16), (2.8, 'click', -14)],
    'lockdown': [(0.7, 'click', -14), (1.55, 'click', -14)] + [(t, 'key', -20) for t in frames(72, 4, 3)],
}


def run(cmd):
    subprocess.run(cmd, check=True)


def text(theme, s):
    return s.upper() if theme == 'pixel' else s


# ------------------------------------------------------------------ plan of one theme trailer
def theme_plan(theme):
    th = THEMES[theme]
    A, B, C = th['A'], th['B'], th['C']
    segs, ovls, flashes, cards = [], [], [], {}

    def card(name, query, d=None):
        q = f'theme={theme}&card={query}' + (f'&d={d:.3f}' if d else '')
        path = WORK / 'cards' / theme / f'{name}.mov'
        cards[str(path)] = q
        return path

    def clip(shot, t0, t1, zoom=(1.0, 1.0), focus=(0.5, 0.5), dur=None):
        d = dur or (t1 - t0)
        segs.append(dict(kind='clip', theme=theme, src=str(WORK / 'clips' / theme / f'{shot}.mp4'), shot=shot, t0=t0, t1=t1, dur=d, zoom=zoom, focus=focus))

    def full(name, query, d):
        segs.append(dict(kind='card', src=str(card(name, query, d)), dur=d))

    def lower(at, d, a, b):
        ovls.append(dict(at=at, dur=d, src=str(card(f'lower-{a.split(".")[0].lower()}', f'lower&a={a}&b={b}', d))))

    # Intro: cold open, boot, hook, login, desktop.
    full('cold', f'cold&a={text(theme, "07.12.2026 · 17:20 Uhr")}&b={text(theme, "Server Eichenhain")}', 3.0)
    boot = A - 3.0 - 2.4 - 3.6 - 2.0
    bios = max(1.2, boot - 1.3)
    clip('boot', 0.3, 0.3 + min(bios, 3.4), zoom=(1.75, 1.85), focus=(0.0, 0.0), dur=bios)
    clip('boot', 4.0, 5.3, zoom=(1.3, 1.45), focus=(0.5, 0.42), dur=boot - bios)
    full('hook', f'hook&full=1&a={text(theme, "Ein Item ist verschwunden.")}', 2.4)
    clip('login', 1.6, 5.2, zoom=(1.5, 1.32), focus=(0.5, 0.42))
    clip('desktop', 1.2, 3.2, zoom=(1.0, 1.06), focus=(0.0, 1.0))
    t = A
    flashes.append(A)
    # Build: tracker, DNA search, archive, replay dialog, second hook.
    lower(t + 0.2, 2.4, text(theme, 'ONLINE_TRACKER.exe'), text(theme, 'Wer war wann online?'))
    clip('tracker', 0.8, 3.4, zoom=(1.0, 1.08), focus=(0.6, 0.7)); t += 2.6
    lower(t + 0.2, 2.2, text(theme, 'DNA_SUCHE.exe'), text(theme, 'Jedes Item hat eine Spur.'))
    clip('dna', 0.9, 3.3, zoom=(1.04, 1.0), focus=(0.3, 0.2)); t += 2.4
    arch = B - t - 2.0 - 1.8
    lower(t + 0.3, min(3.4, arch - 0.4), text(theme, 'ARCHIV_2026.exe'), text(theme, 'Jede Akte, in 3D zum Durchblättern.'))
    clip('archive', 0.6, 9.3, zoom=(1.0, 1.05), dur=arch); t += arch
    clip('replaygen', 0.7, 2.7, zoom=(1.0, 1.1), focus=(0.5, 0.55)); t += 2.0
    full('hook2', f'hook&full=1&a={text(theme, "Jetzt sieh, was wirklich passiert ist.")}', 1.8); t += 1.8
    flashes.append(B)
    # Peak: replay cameras, then quick cuts until the tail.
    lower(B + 0.2, 4.6, text(theme, 'REPLAY.exe'), text(theme, 'Der Fall in 3D. Fünf Kameras. Röntgenblick.'))
    clip('drone', 1.0, 3.6, zoom=(1.0, 1.07)); t = B + 2.6
    clip('pov', 1.0, 3.4, zoom=(1.05, 1.0)); t += 2.4
    clip('xray', 1.4, 4.0); t += 2.6
    rest = C - t
    fillers = [('minimap', 1.0, 2.6), ('map', 2.2, 3.7), ('lockdown', 1.4, 2.9), ('saver', 0.4, 1.9)]
    chosen = []
    for f in fillers:
        if sum(x[2] - x[1] for x in chosen) + (f[2] - f[1]) <= rest + 0.3:
            chosen.append(f)
    total = sum(x[2] - x[1] for x in chosen)
    for name, a, b in chosen:
        clip(name, a, b, dur=(b - a) * rest / total)
    flashes.append(C)
    # Tail: numbers, end card.
    full('stats', f'stats&a=23|Fenster;5|Kameras im Replay;3|Themes;100 %|erfundene Daten&b={text(theme, "VAULT-OS 95 in Zahlen")}', 3.0)
    full('end', f'end&a={text(theme, "Theme: " + th["label"])}&b=Jetzt als Vorschau in CraftControl 1.3.0', FINAL_LEN - C - 3.0)
    return dict(name=f'vault-os-trailer-{theme}', segs=segs, ovls=ovls, flashes=flashes, cards=cards, theme=theme,
                music=str(WORK / 'music' / f'{theme}.mp3'), grade=th['grade'], flash=th['flash'])


# ------------------------------------------------------------------ plan of the combined trailer
def all_plan():
    segs, ovls, flashes, cards = [], [], [], {}

    def card(theme, name, query, d=None, off=None):
        q = f'theme={theme}&card={query}' + (f'&d={d:.3f}' if d else '') + (f'&off={off}' if off else '')
        path = WORK / 'cards' / 'all' / f'{theme}-{name}.mov'
        cards[str(path)] = q
        return path

    def clip(theme, shot, t0, t1, zoom=(1.0, 1.0), focus=(0.5, 0.5), dur=None):
        segs.append(dict(kind='clip', theme=theme, src=str(WORK / 'clips' / theme / f'{shot}.mp4'), shot=shot, t0=t0, t1=t1,
                         dur=dur or (t1 - t0), zoom=zoom, focus=focus))

    def full(theme, name, query, d):
        segs.append(dict(kind='card', src=str(card(theme, name, query, d)), dur=d))

    def tag(theme, at, d, label, pos):
        ovls.append(dict(at=at, dur=d, src=str(card(theme, f'tag-{pos}-{label.lower().replace(" ", "-").replace(".", "")}', f'tag&a={label}&b={pos}', d))))

    R, W, P = 'realistic', 'watercolor', 'pixel'
    # Realistic part (music: realistic 0 to 24 s).
    full(R, 'cold', 'cold&a=Ein Betriebssystem.&b=Drei Welten.', 3.0)
    full(R, 'section', 'section&a=REALISTISCH&b=Dunkel. Ernst. Detailreich.', 1.8)
    clip(R, 'boot', 0.3, 2.8, zoom=(1.75, 1.85), focus=(0.0, 0.0))
    clip(R, 'login', 2.0, 5.2, zoom=(1.5, 1.32), focus=(0.5, 0.42))
    clip(R, 'archive', 0.6, 9.3, zoom=(1.0, 1.05), dur=5.5)
    flashes.append((16.0, 'white@0.85'))
    clip(R, 'drone', 1.0, 3.5, zoom=(1.0, 1.07))
    clip(R, 'xray', 1.4, 4.0, zoom=(1.0, 1.1), focus=(0.5, 0.4))
    clip(R, 'map', 1.2, 3.6, zoom=(1.0, 1.05))
    # Watercolor part (music: watercolor 13.37 to 33.37 s).
    flashes.append((23.5, '0xfff6e4@0.9'))
    full(W, 'section', 'section&a=AQUARELL&b=Weich. Warm. Handgemalt.', 1.8)
    clip(W, 'desktop', 1.2, 3.7, zoom=(1.0, 1.06), focus=(0.0, 1.0))
    clip(W, 'tracker', 0.8, 3.4, zoom=(1.0, 1.08), focus=(0.6, 0.7))
    clip(W, 'archive', 2.6, 9.3, zoom=(1.0, 1.05), dur=4.2)
    clip(W, 'pov', 1.0, 3.4, zoom=(1.05, 1.0))
    clip(W, 'drone', 1.0, 3.5, zoom=(1.0, 1.07))
    clip(W, 'minimap', 1.0, 4.5)
    # Pixel part (music: pixel 28.72 s to the end).
    flashes.append((43.0, '0xffd23f@0.8'))
    full(P, 'section', 'section&a=PIXEL&b=KLAR. SCHNELL. KANTIG.', 1.6)
    clip(P, 'dna', 0.9, 3.3, zoom=(1.04, 1.0), focus=(0.3, 0.2))
    clip(P, 'lockdown', 0.6, 3.0)
    clip(P, 'xray', 1.6, 3.8, zoom=(1.0, 1.1), focus=(0.5, 0.4))
    t_switch = sum(int(round(x['dur'] * FPS)) for x in segs) / FPS
    segs.append(dict(kind='clip', theme=R, src=str(WORK / 'clips' / 'realistic' / 'themeswitch.mp4'), shot='themeswitch',
                     t0=0.9, t1=5.6, dur=4.0, zoom=(1.0, 1.0), focus=(0.5, 0.5)))
    tag(P, t_switch + 0.2, 3.6, 'EIN KLICK. NEUES THEME.', 'center')
    t_split = t_switch + 4.0
    flashes.append((t_split, 'white@0.7'))
    segs.append(dict(kind='split3', srcs=[str(WORK / 'clips' / th / 'xray.mp4') for th in (R, W, P)], t0=1.8, t1=4.2, dur=2.4, cx=640))
    tag(R, t_split + 0.1, 2.3, 'REALISTISCH', 'left')
    tag(W, t_split + 0.1, 2.3, 'Aquarell', 'center')
    tag(P, t_split + 0.1, 2.3, 'PIXEL', 'right')
    end = 62.28 - (t_split + 2.4)
    full(P, 'end', 'end&a=3 THEMES · 1 SYSTEM&b=JETZT ALS VORSCHAU IN CRAFTCONTROL 1.3.0', end)
    plan = dict(name='vault-os-trailer-alle-themes', segs=segs, ovls=ovls, flashes=flashes, cards=cards, theme='all',
                grade='null', flash=None)
    plan['extra_sfx'] = [(23.45, 'impact', -8), (43.0, 'impact', -8), (t_split, 'impact', -10), (23.2, 'whoosh', -14), (42.7, 'whoosh', -14)]
    music = [(0.0, music_array(str(WORK / 'music' / 'realistic.mp3'), 0, 24.0), 0, 0, 0.5),
             (23.5, music_array(str(WORK / 'music' / 'watercolor.mp3'), 13.37, 20.0), 0, 0.25, 0.5),
             (43.0, music_array(str(WORK / 'music' / 'pixel.mp3'), 28.72, 19.28), -1, 0.25, 1.2)]
    return plan, music


# ------------------------------------------------------------------ rendering
def render_cards(cards):
    todo = [(p, q) for p, q in cards.items() if not Path(p).exists()]
    if not todo:
        return
    jobs = WORK / 'cards' / 'jobs.txt'
    jobs.parent.mkdir(parents=True, exist_ok=True)
    jobs.write_text('\n'.join(f'{p} {q}' for p, q in todo))
    run(['node', str(HERE / 'cards.mjs'), str(jobs)])


def nframes(d):
    return int(round(d * FPS))


def render_segment(seg, out):
    n = nframes(seg['dur'])
    if seg['kind'] == 'split3':
        ins, parts = [], []
        for k, src in enumerate(seg['srcs']):
            ins += ['-i', src]
            parts.append(f"[{k}:v]trim=start={seg['t0']:.4f}:end={seg['t1']:.4f},setpts=PTS-STARTPTS,fps={FPS},"
                         f"tpad=stop_mode=clone:stop_duration=2,crop=640:1080:{seg.get('cx', 640)}:0[p{k}]")
        graph = ';'.join(parts) + ';[p0][p1][p2]hstack=3,drawbox=x=637:y=0:w=6:h=1080:color=black:t=fill,drawbox=x=1277:y=0:w=6:h=1080:color=black:t=fill,format=yuv420p[v]'
        run(['ffmpeg', '-y', '-loglevel', 'error', *ins, '-filter_complex', graph, '-map', '[v]', '-frames:v', str(n),
             '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-r', str(FPS), str(out)])
        return
    if seg['kind'] == 'card':
        run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', f'color=c=black:s=1920x1080:r={FPS}', '-i', seg['src'],
             '-filter_complex', '[0][1]overlay=eof_action=repeat,format=yuv420p', '-frames:v', str(n),
             '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-r', str(FPS), str(out)])
        return
    speed = (seg['t1'] - seg['t0']) / seg['dur']
    z0, z1 = seg['zoom']
    fx, fy = seg['focus']
    d = seg['dur']
    vf = [f'trim=start={seg["t0"]:.4f}:end={seg["t1"]:.4f}', f'setpts=(PTS-STARTPTS)/{speed:.5f}', f'fps={FPS}',
          'tpad=stop_mode=clone:stop_duration=2']
    if z0 != 1.0 or z1 != 1.0:
        z = f'({z0}+({z1}-{z0})*min(t/{d:.4f}\\,1))'
        vf += [f"scale=w='trunc(1920*{z}/2)*2':h=-2:eval=frame:flags=bicubic",
               f"crop=1920:1080:x='(iw-1920)*{fx}':y='(ih-1080)*{fy}'"]
    vf.append('format=yuv420p')
    run(['ffmpeg', '-y', '-loglevel', 'error', '-i', seg['src'], '-vf', ','.join(vf), '-frames:v', str(n),
         '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-r', str(FPS), '-an', str(out)])


def sfx_events(plan):
    events, t = [], 0.0
    for seg in plan['segs']:
        if seg['kind'] == 'clip':
            speed = (seg['t1'] - seg['t0']) / seg['dur']
            for ct, name, gain in CLIP_SFX.get(seg['shot'], []):
                if seg['t0'] <= ct < seg['t1']:
                    if seg.get('theme') == 'pixel' and name == 'click':
                        name = 'blip'
                    events.append((t + (ct - seg['t0']) / speed, name, gain))
        else:
            events.append((max(0.0, t - 0.25), 'whoosh', -16))
        t += nframes(seg['dur']) / FPS
    return events


def read_wav(path):
    with wave.open(str(path)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(np.float32) / 32767
    return x


def music_array(path, start=0.0, length=None):
    cmd = ['ffmpeg', '-loglevel', 'error', '-ss', str(start), '-i', path, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-']
    if length:
        cmd[5:5] = ['-t', str(length)]
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()


def mix_audio(length, music_parts, events):
    mix = np.zeros((int(length * SR) + SR, 2), np.float32)
    for at, arr, gain_db, fade_in, fade_out in music_parts:
        a = arr * (10 ** (gain_db / 20))
        n = len(a)
        if fade_in:
            k = min(n, int(fade_in * SR)); a[:k] *= np.linspace(0, 1, k)[:, None]
        if fade_out:
            k = min(n, int(fade_out * SR)); a[n - k:] *= np.linspace(1, 0, k)[:, None]
        i = int(at * SR)
        mix[i:i + n] += a[: len(mix) - i]
    cache = {}
    for at, name, gain in events:
        if name not in cache:
            cache[name] = read_wav(WORK / 'sfx' / f'{name}.wav')
        s = cache[name] * (10 ** (gain / 20))
        i = int(at * SR)
        if i >= len(mix):
            continue
        s = s[: len(mix) - i]
        mix[i:i + len(s), 0] += s
        mix[i:i + len(s), 1] += s
    mix = mix[: int(length * SR)]
    k = int(0.8 * SR)
    mix[-k:] *= np.linspace(1, 0, k)[:, None]
    mix = np.tanh(mix * 1.1) / np.tanh(1.1)
    # (Opus 5.5) The float signal goes to the master stage; nothing is clipped here any more.
    return mix


def write_wav(path, x):
    """Stereo float in -1..1 to 16-bit PCM. The clip is only a guard, the limiter keeps the
    signal well below full scale."""
    data = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(data.tobytes())


def read_stereo(path):
    """(Opus 5.5) Any audio file (first audio stream) as stereo float at SR."""
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(path), '-map', '0:a:0', '-ac', '2', '-ar', str(SR),
                          '-f', 'f32le', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()


def measure_pcm(x):
    """(Opus 5.5) loudnorm analysis of a float signal: (LUFS, dBTP, LRA)."""
    proc = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                           '-af', 'loudnorm=print_format=json', '-f', 'null', '-'],
                          input=np.ascontiguousarray(x, np.float32).tobytes(), capture_output=True, check=True)
    err = proc.stderr.decode()
    data = json.loads(err[err.rindex('{'):err.rindex('}') + 1])
    return float(data['input_i']), float(data['input_tp']), float(data['input_lra'])


def limit(x, gain_db, ceiling_db):
    """(Opus 5.5) Static gain, then ffmpeg's alimiter at 4x sample rate, so that the limit
    also catches most peaks between the samples. A fixed gain keeps the dynamics; no
    dynamic loudnorm."""
    chain = (f'volume={gain_db:.3f}dB:precision=float,aresample={SR * 4},'
             f'alimiter=limit={10 ** (ceiling_db / 20):.5f}:attack=5:release=50:level=0:latency=1,'
             f'aresample={SR}')
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                          '-af', chain, '-f', 'f32le', '-'],
                         input=np.ascontiguousarray(x, np.float32).tobytes(), check=True, capture_output=True).stdout
    y = np.frombuffer(raw, np.float32).reshape(-1, 2)
    out = np.zeros_like(x)
    out[: min(len(x), len(y))] = y[: len(x)]
    return out


def passes(lufs, peak):
    return TARGET_LUFS - LUFS_TOLERANCE <= lufs <= TARGET_LUFS + LUFS_TOLERANCE and peak <= MAX_TRUE_PEAK


def master(mix, mux, work):
    """(Opus 5.5) Master stage: loudness to -14 LUFS, limiter, encode, measure the finished
    file, adjust and repeat (at most MAX_PASSES times). `mux(wav)` encodes the soundtrack
    into the final file and returns its path."""
    lufs0, peak0, lra0 = measure_pcm(mix)
    print(f'[master] before: {lufs0:.1f} LUFS, {peak0:.1f} dBTP, LRA {lra0:.1f} LU')
    gain, ceiling = TARGET_LUFS - lufs0, LIMIT_START
    for n in range(1, MAX_PASSES + 1):
        wav = work / 'audio.wav'
        write_wav(wav, limit(mix, gain, ceiling))
        out = mux(wav)
        lufs, peak, lra = measure(out)
        print(f'[master] pass {n}: gain {gain:+.2f} dB, limit {ceiling:.2f} dBFS -> '
              f'{lufs:.1f} LUFS, {peak:.1f} dBTP, LRA {lra:.1f} LU')
        if passes(lufs, peak):
            if abs(lra - lra0) > MAX_LRA_SHIFT:
                raise SystemExit(f'[master] {out}: LRA moved from {lra0:.1f} to {lra:.1f} LU, more than '
                                 f'{MAX_LRA_SHIFT:.0f} LU; the limiter works too hard')
            return out, (lufs0, peak0, lra0), (lufs, peak, lra)
        if peak > MAX_TRUE_PEAK:
            ceiling -= peak - MAX_TRUE_PEAK + 0.2
        gain += TARGET_LUFS - lufs
    raise SystemExit(f'[master] {out}: targets not met after {MAX_PASSES} passes '
                     f'({lufs:.1f} LUFS, {peak:.1f} dBTP; target {TARGET_LUFS:.1f} ± {LUFS_TOLERANCE} LUFS, '
                     f'at most {MAX_TRUE_PEAK:.1f} dBTP)')


def mux_into(video, out):
    """(Opus 5.5) A mux function for master(): video stream copied, soundtrack as AAC."""
    def mux(wav):
        run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(video), '-i', str(wav), '-map', '0:v:0', '-map', '1:a:0',
             '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', str(out)])
        return out
    return mux


def build(plan, music_parts=None):
    name = plan['name']
    work = WORK / 'work' / name
    work.mkdir(parents=True, exist_ok=True)
    render_cards(plan['cards'])
    listing = []
    for i, seg in enumerate(plan['segs']):
        out = work / f'seg_{i:02d}.mp4'
        spec = work / f'seg_{i:02d}.json'
        key = json.dumps(seg, sort_keys=True) + ''.join(str(Path(p).stat().st_mtime) for p in seg.get('srcs', [seg.get('src')]))
        if not (out.exists() and spec.exists() and spec.read_text() == key):
            render_segment(seg, out)
            spec.write_text(key)
        listing.append(f"file '{out}'")
    (work / 'list.txt').write_text('\n'.join(listing))
    base = work / 'base.mp4'
    run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(work / 'list.txt'), '-c', 'copy', str(base)])
    length = sum(nframes(s['dur']) for s in plan['segs']) / FPS
    # Overlays (lower thirds, tags), flashes at the section starts, grade, fade out.
    inputs = ['-i', str(base)]
    chain, last = [], '[0:v]'
    for k, o in enumerate(plan['ovls'], start=1):
        inputs += ['-i', o['src']]
        chain.append(f"[{k}:v]setpts=PTS-STARTPTS+{o['at']:.4f}/TB[o{k}]")
        chain.append(f"{last}[o{k}]overlay=eof_action=pass:enable='between(t,{o['at']:.4f},{o['at'] + o['dur']:.4f})'[v{k}]")
        last = f'[v{k}]'
    for j, fl in enumerate(plan['flashes']):
        at, spec = fl if isinstance(fl, tuple) else (fl, plan['flash'])
        color, alpha = spec.split('@')
        chain.append(f"color=c={color}:s=1920x1080:r={FPS}:d=0.4,format=rgba,colorchannelmixer=aa={alpha},"
                     f"fade=in:st=0:d=0.04:alpha=1,fade=out:st=0.06:d=0.3:alpha=1,setpts=PTS+{max(0, at - 0.03):.4f}/TB[f{j}]")
        chain.append(f"{last}[f{j}]overlay=eof_action=pass[w{j}]")
        last = f'[w{j}]'
    chain.append(f"{last}{plan['grade']},fade=out:st={length - 0.8:.3f}:d=0.8,format=yuv420p[vout]")
    video = work / 'video.mp4'
    run(['ffmpeg', '-y', '-loglevel', 'error', *inputs, '-filter_complex', ';'.join(chain), '-map', '[vout]',
         '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-r', str(FPS), str(video)])
    if music_parts is None:
        music_parts = [(0.0, music_array(plan['music'], 0, length), 0, 0, 1.2)]
    mix = mix_audio(length, music_parts, sfx_events(plan) + plan.get('extra_sfx', []))
    # (Opus 5.5) The final picture is encoded once; the master stage only remuxes the sound.
    final_video = work / 'video-final.mp4'
    run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(video), '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '21',
         '-maxrate', '16M', '-bufsize', '32M', '-pix_fmt', 'yuv420p', str(final_video)])
    out = WORK / 'out' / f'{name}.mp4'
    out.parent.mkdir(parents=True, exist_ok=True)
    master(mix, mux_into(final_video, out), work)
    (work / 'plan.json').write_text(json.dumps(plan, indent=1, default=str))
    print(f'[edit] {out} ({length:.2f} s)')
    return out


def measure(path):
    """(Opus 5.5) Integrated loudness and true peak of a file, measured by loudnorm (EBU R128)."""
    proc = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-map', '0:a:0',
                           '-af', 'loudnorm=print_format=json', '-f', 'null', '-'],
                          capture_output=True, text=True, check=True)
    report = proc.stderr[proc.stderr.rindex('{'):proc.stderr.rindex('}') + 1]
    data = json.loads(report)
    return float(data['input_i']), float(data['input_tp']), float(data['input_lra'])



def selftest():
    """(Opus 5.5) The master stage on a synthetic signal: 10 s quiet and 10 s loud sine (16 dB
    apart), each with 2 ms bursts every two seconds that stand 15 dB above the sine. "Before" is the old way, a
    fixed gain to -14 LUFS with the hard clip of the 16-bit conversion, "after" the same
    signal through the master stage. Both are AAC in .m4a."""
    work = WORK / 'selftest'
    work.mkdir(parents=True, exist_ok=True)
    expr = ('if(lt(t,10),0.012,0.08)*(sin(2*PI*220*t)'
            '+if(lt(mod(t,2),0.002),6,0)*sin(2*PI*2500*t))')
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'lavfi', '-i', f"aevalsrc='{expr}|{expr}':s={SR}:d=20",
                          '-f', 'f32le', '-'], check=True, capture_output=True).stdout
    tone = np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
    mix = np.tanh(tone * 1.1) / np.tanh(1.1)
    old_wav, old_out = work / 'before.wav', work / 'before.m4a'
    write_wav(old_wav, mix * 10 ** ((TARGET_LUFS - measure_pcm(mix)[0]) / 20))
    run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(old_wav), '-c:a', 'aac', '-b:a', '192k', str(old_out)])
    before = measure(old_out)

    def mux(wav):
        out = work / 'after.m4a'
        run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-c:a', 'aac', '-b:a', '192k', str(out)])
        return out

    _, _, after = master(mix, mux, work)
    for label, (lufs, peak, lra) in (('before', before), ('after', after)):
        print(f'[selftest] {label}: {lufs:.1f} LUFS, {peak:.1f} dBTP, LRA {lra:.1f} LU, '
              f'{"PASS" if passes(lufs, peak) else "FAIL"}')
    if not passes(*after[:2]):
        sys.exit(1)


if __name__ == '__main__':
    which = ARGS[0] if ARGS else 'realistic'
    if which == 'measure':
        print(f'file\tLUFS (integrated)\ttrue peak (dBTP)\tLRA (LU)\tPrüfung '
              f'({TARGET_LUFS - LUFS_TOLERANCE:.1f} to {TARGET_LUFS + LUFS_TOLERANCE:.1f} LUFS, '
              f'at most {MAX_TRUE_PEAK:.1f} dBTP)')
        failed = 0
        for path in ARGS[1:]:
            lufs, peak, lra = measure(path)
            ok = passes(lufs, peak)
            failed += not ok
            print(f'{Path(path).name}\t{lufs:.1f}\t{peak:.1f}\t{lra:.1f}\t{"PASS" if ok else "FAIL"}')
        sys.exit(1 if failed else 0)
    elif which == 'remaster':
        video, audio, out = (Path(a) for a in ARGS[1:4])
        work = out.parent / f'.{out.stem}-work'
        work.mkdir(parents=True, exist_ok=True)
        master(read_stereo(audio), mux_into(video, out), work)
        print(f'[edit] {out}')
    elif which == 'selftest':
        selftest()
    elif which == 'combined':
        plan, music = all_plan()
        build(plan, music)
    else:
        for theme in (THEMES if which == 'all' else [which]):
            build(theme_plan(theme))
