// Sounds of the replay engine (PLAN 7). (Opus 5.5)
import { describe, expect, it } from 'vitest';
import { CASE_IDS } from '@/config/brand';
import { buildReplay } from '@/data/mock/replay';
import { resolveWindow } from './choreo/window';
import { ReplayEngine, type ReplaySound } from './engine';

const data = buildReplay(CASE_IDS.item);

function setup(camera: 'bodycam' | 'drone') {
  const sounds: ReplaySound[] = [];
  const engine = new ReplayEngine(data, resolveWindow(data, {}), {
    camera,
    auto: false,
    still: true,
    play: (sound) => sounds.push(sound),
  });
  return { engine, sounds };
}

describe('replay sounds', () => {
  it('beeps REC every 30 s of playback with the bodycam', () => {
    const { engine, sounds } = setup('bodycam');
    engine.play();
    for (let i = 0; i < 650; i += 1) engine.frame(100, i * 100);
    expect(sounds.filter((s) => s === 'recBeep')).toHaveLength(2);
  });

  it('stays quiet with another camera', () => {
    const { engine, sounds } = setup('drone');
    engine.play();
    for (let i = 0; i < 650; i += 1) engine.frame(100, i * 100);
    expect(sounds).not.toContain('recBeep');
  });

  it('beeps on a manual camera switch, also while paused', () => {
    const { engine, sounds } = setup('drone');
    engine.setCamera('pov');
    expect(sounds).toEqual(['bodycam']);
    engine.setCamera('drone', { instant: true });
    expect(sounds).toEqual(['bodycam']);
  });
});
