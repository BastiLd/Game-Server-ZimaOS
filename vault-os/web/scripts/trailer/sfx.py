#!/usr/bin/env python3
"""Synthesised sound effects for the VAULT-OS trailers, written by Claude Opus 5.5.

python3 sfx.py <out_dir> writes click, key, paper, whoosh, impact, blip and boot as 44.1 kHz
WAV files. Only numpy, no samples from anywhere else.
"""
import sys
import wave
from pathlib import Path

import numpy as np

SR = 44100
rng = np.random.default_rng(95)


def save(path: Path, x: np.ndarray) -> None:
    x = np.clip(x, -1, 1)
    data = (x * 32767).astype('<i2')
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


def env(n: int, attack: float, decay: float) -> np.ndarray:
    t = np.arange(n) / SR
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    return a * np.exp(-np.maximum(t - attack, 0) / decay)


def lowpass(x: np.ndarray, k: int) -> np.ndarray:
    return np.convolve(x, np.ones(k) / k, mode='same')


def main(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    # Mouse click: two very short ticks.
    n = int(0.05 * SR)
    tick = rng.standard_normal(n) * env(n, 0.0005, 0.004)
    tick += np.sin(2 * np.pi * 2400 * np.arange(n) / SR) * env(n, 0.0002, 0.003) * 0.6
    click = np.concatenate([tick, np.zeros(int(0.045 * SR)), tick * 0.7])
    save(out / 'click.wav', click * 0.8)
    # Key press: softer, darker tick.
    n = int(0.06 * SR)
    key = lowpass(rng.standard_normal(n), 6) * env(n, 0.0008, 0.012)
    save(out / 'key.wav', key * 0.9)
    # Paper turn: band-limited noise swell.
    n = int(0.45 * SR)
    t = np.arange(n) / SR
    paper = (lowpass(rng.standard_normal(n), 3) - lowpass(rng.standard_normal(n), 40)) * np.sin(np.pi * t / t[-1]) ** 2
    save(out / 'paper.wav', paper * 0.5)
    # Whoosh: noise through a moving low-pass, rising then falling.
    n = int(0.7 * SR)
    t = np.arange(n) / SR
    noise = rng.standard_normal(n)
    shape = np.sin(np.pi * np.clip(t / 0.7, 0, 1)) ** 1.5
    whoosh = np.zeros(n)
    for k, w in ((24, 0.6), (8, 0.3), (3, 0.15)):
        whoosh += lowpass(noise, k) * w
    whoosh *= shape
    save(out / 'whoosh.wav', whoosh / np.abs(whoosh).max() * 0.7)
    # Impact: sub drop plus a noise burst.
    n = int(1.6 * SR)
    t = np.arange(n) / SR
    freq = 70 * np.exp(-t * 1.6) + 32
    sub = np.sin(2 * np.pi * np.cumsum(freq) / SR) * env(n, 0.002, 0.5)
    burst = lowpass(rng.standard_normal(n), 10) * env(n, 0.001, 0.08)
    save(out / 'impact.wav', np.tanh((sub * 0.9 + burst * 0.6) * 1.4) * 0.8)
    # 8-bit blip for the pixel theme (square wave, pitch up).
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    f = np.where(t < 0.03, 880, 1320)
    blip = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * env(n, 0.001, 0.05)
    save(out / 'blip.wav', blip * 0.35)
    # Boot beep: one short PC speaker tone.
    n = int(0.18 * SR)
    t = np.arange(n) / SR
    beep = np.sign(np.sin(2 * np.pi * 1000 * t)) * np.clip(1 - t / 0.18, 0, 1) ** 0.3
    save(out / 'boot.wav', lowpass(beep, 4) * 0.3)
    print(f'[sfx] written to {out}')


if __name__ == '__main__':
    main(Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/tr/sfx'))
