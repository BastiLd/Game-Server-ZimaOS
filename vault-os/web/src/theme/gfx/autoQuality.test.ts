// (Opus 5.5) Auto quality rules of PLAN 12.8.
import { beforeEach, describe, expect, it } from 'vitest';
import { capLevel, QualityMeter, resetSessionCaps, sessionCap } from './autoQuality';

/** Feeds `count` frames `step` ms apart, starting at `from`; returns the time after the last. */
function feed(meter: QualityMeter, from: number, count: number, step: number): number {
  let now = from;
  for (let i = 0; i < count; i += 1) {
    meter.frame(now);
    now += step;
  }
  return now;
}

describe('auto quality', () => {
  beforeEach(() => resetSessionCaps());

  it('switches 3D off when the 30 loading frames average above 60 ms', () => {
    const meter = new QualityMeter('replay', { auto: true, loadTest: true }, 'low');
    feed(meter, 0, 40, 80);
    expect(sessionCap('replay')).toBe('off');
  });

  it('keeps 3D when loading is fast and asks for frames until the test is done', () => {
    const meter = new QualityMeter('replay', { auto: false, loadTest: true }, 'high');
    expect(meter.frame(0)).toBe(true);
    feed(meter, 16, 40, 16);
    expect(sessionCap('replay')).toBeNull();
    expect(meter.frame(10_000)).toBe(false);
  });

  it('drops one level after 1 s warm-up and 2 s above 22 ms, never below low', () => {
    const meter = new QualityMeter('archive', { auto: true, loadTest: false }, 'high');
    feed(meter, 0, 200, 30);
    expect(sessionCap('archive')).toBe('medium');
    meter.update({ auto: true, loadTest: false }, 'medium');
    feed(meter, 10_000, 200, 30);
    expect(sessionCap('archive')).toBe('low');
    meter.update({ auto: true, loadTest: false }, 'low');
    feed(meter, 20_000, 200, 30);
    expect(sessionCap('archive')).toBe('low');
  });

  it('does not measure idle gaps, fixed levels or the 3 s after a theme switch', () => {
    const idle = new QualityMeter('archive', { auto: true, loadTest: false }, 'high');
    feed(idle, 0, 50, 400);
    expect(sessionCap('archive')).toBeNull();
    const fixed = new QualityMeter('archive', { auto: false, loadTest: false }, 'high');
    feed(fixed, 0, 200, 30);
    expect(sessionCap('archive')).toBeNull();
    const paused = new QualityMeter('archive', { auto: true, loadTest: false }, 'high');
    paused.pause(0, 3000);
    feed(paused, 0, 95, 30);
    expect(sessionCap('archive')).toBeNull();
  });

  it('caps a level at the session level', () => {
    expect(capLevel('high', 'medium')).toBe('medium');
    expect(capLevel('low', 'medium')).toBe('low');
    expect(capLevel('high', null)).toBe('high');
  });
});
