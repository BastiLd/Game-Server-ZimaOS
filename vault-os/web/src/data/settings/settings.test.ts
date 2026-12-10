// Config check (PLAN 13.4): the settings window and the plugin read the same file, and
// every key of that file is understood.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CONFIG_YML } from '../mock/configYml.generated';
import { DEFAULT_VALUES, PARSED_CONFIG, RIGHTS, SETTINGS, SETTING_BY_KEY } from './schema';
import { formatValue, parseConfig, renderConfig } from './yaml';

const pluginFile = fileURLToPath(
  new URL('../../../../plugin/src/main/resources/config.yml', import.meta.url),
);

describe('config.yml', () => {
  it('is the same text in the plugin skeleton and in the web app', () => {
    expect(CONFIG_YML).toBe(readFileSync(pluginFile, 'utf8'));
  });

  it('is read completely: 47 keys, each with its default', () => {
    expect(PARSED_CONFIG.entries).toHaveLength(47);
    expect(DEFAULT_VALUES['server-name']).toBe('EICHENHAIN');
    expect(DEFAULT_VALUES['radar.horizontal-chunks']).toBe(8);
    expect(DEFAULT_VALUES['voice.record-audio']).toBe(false);
    expect(DEFAULT_VALUES['retention.case-files']).toBe('forever');
    expect(DEFAULT_VALUES['lockdown.interrogation-room']).toEqual({ world: 'world', x: 200, y: 80, z: 200 });
    expect(DEFAULT_VALUES['lockdown.blocked']).toEqual([
      'movement',
      'block-break',
      'ender-pearl',
      'commands',
    ]);
  });

  it('takes ranges and locks from the comments', () => {
    const chunks = SETTING_BY_KEY.get('radar.horizontal-chunks');
    expect([chunks?.min, chunks?.max]).toEqual([1, 16]);
    const release = SETTING_BY_KEY.get('lockdown.auto-release-minutes');
    expect([release?.min, release?.max]).toEqual([0, 1440]);
    const locked = SETTINGS.filter((def) => def.locked).map((def) => def.key);
    expect(locked).toEqual([
      'voice.record-audio',
      'retention.case-files',
      'security.two-factor',
      'security.audit-log',
    ]);
    expect(SETTING_BY_KEY.get('lockdown.default-mode')?.choices).toEqual(['freeze', 'interrogation-room']);
  });

  it('writes the unchanged values back character by character', () => {
    const text = renderConfig(PARSED_CONFIG, DEFAULT_VALUES)
      .map((line) => line.text)
      .join('\n');
    expect(`${text}\n`).toBe(CONFIG_YML);
  });

  it('marks exactly the changed lines and keeps the comments', () => {
    const lines = renderConfig(PARSED_CONFIG, { ...DEFAULT_VALUES, 'radar.horizontal-chunks': 12 });
    const changed = lines.filter((line) => line.changed);
    expect(changed).toHaveLength(1);
    expect(changed[0]?.text).toBe('  horizontal-chunks: 12        # 1–16, entspricht 128 Blöcken');
    const again = parseConfig(lines.map((line) => line.text).join('\n'));
    expect(formatValue(again.entries.find((e) => e.key === 'radar.horizontal-chunks')?.value ?? '')).toBe(
      '12',
    );
  });

  it('knows the 21 rights of the matrix', () => {
    expect(RIGHTS).toHaveLength(21);
    expect(RIGHTS.filter((right) => right.high).map((right) => right.key)).toEqual([
      'lockdown.use',
      'inventory.edit',
      'rollback.run',
      'console.use',
      'server.control',
      'files.edit',
      'backups.manage',
      'roles.edit',
    ]);
  });
});
