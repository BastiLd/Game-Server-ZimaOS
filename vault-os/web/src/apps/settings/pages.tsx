'use client';

import { useState } from 'react';
import { PLAYERS, THEMES } from '@/config/brand';
import { useAudioStore } from '@/audio/engine';
import { PARSED_CONFIG, SETTINGS, type SettingsPage } from '@/data/settings/schema';
import { renderConfig } from '@/data/settings/yaml';
import { de } from '@/i18n/de';
import { notAvailable } from '@/os/dialogs';
import { FONT_SCALES, QUALITY_LEVELS, usePrefsStore } from '@/state/prefs';
import { useSettingsStore } from '@/state/settings';
import { ThemeScope } from '@/theme/ThemeProvider';
import { useThemeStore } from '@/theme/store';
import { Badge, Button, GroupBox, Radio, Select, Slider, Table, TextField, cx } from '@/ui';
import { CodeLine } from '../shared/Code';
import { Toggle } from '../shared/Toggle';
import { SettingRow } from './SettingRow';
import s from './settings.module.css';

const t = de.settings;

/** A page whose settings come from config.yml, grouped by the section of the file. */
export function ConfigSettings({ page }: { page: SettingsPage }) {
  const defs = SETTINGS.filter((def) => def.page === page);
  const sections = [...new Set(defs.map((def) => def.section))];
  return (
    <div className={s.page}>
      {sections.map((section) => (
        <GroupBox key={section} title={t.sections[section as keyof typeof t.sections] ?? section}>
          <div className={s.settings}>
            {defs
              .filter((def) => def.section === section)
              .map((def) => (
                <SettingRow key={def.key} def={def} />
              ))}
          </div>
        </GroupBox>
      ))}
      {page === 'security' ? <SecurityExtras /> : null}
    </div>
  );
}

/** Own drawing in the look of a code pattern. The cells follow no encoding and cannot be scanned. */
function Pattern() {
  const size = 21;
  const cells: Array<[number, number]> = [];
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) {
      const corner = (x < 6 && y < 6) || (x > 14 && y < 6) || (x < 6 && y > 14);
      if (corner) continue;
      if ((x * 7 + y * 13 + ((x * y) % 5)) % 3 === 0) cells.push([x, y]);
    }
  const frame = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={5} height={5} fill="none" stroke="currentColor" strokeWidth={1} />
      <path d={`M${x + 1.5} ${y + 3.5} L${x + 3.5} ${y + 1.5}`} stroke="currentColor" strokeWidth={1} />
    </g>
  );
  return (
    <svg
      className={s.pattern}
      viewBox="-1 -1 23 23"
      role="img"
      aria-label={t.twoFactor.patternAria}
      shapeRendering="crispEdges"
    >
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="currentColor" />
      ))}
      {frame(0.5, 0.5)}
      {frame(15.5, 0.5)}
      {frame(0.5, 15.5)}
      <path d="M-1 22 L22 -1" stroke="var(--c-error)" strokeWidth={0.8} />
    </svg>
  );
}

function SecurityExtras() {
  const [ended, setEnded] = useState(false);
  const [code, setCode] = useState('');
  const ts = t.sessions;
  return (
    <>
      <GroupBox title={ts.title}>
        <Table
          aria-label={ts.aria}
          head={[ts.user, ts.device, ts.since, ts.state, '']}
          rows={[
            [
              PLAYERS.admin,
              ts.thisDevice,
              ts.now,
              <Badge key="b" tone="ok">
                {ts.active}
              </Badge>,
              <Button
                key="e"
                size="small"
                onClick={() => void notAvailable(ts.endOwn)}
                data-session-end="own"
              >
                {ts.end}
              </Button>,
            ],
            [
              PLAYERS.admin,
              ts.office,
              '07.12.2026 00:21',
              <Badge key="b" tone="muted">
                {ended ? ts.ended : ts.expired}
              </Badge>,
              <Button
                key="e"
                size="small"
                disabled={ended}
                aria-label={ts.endAria(ts.office)}
                onClick={() => setEnded(true)}
                data-session-end="office"
              >
                {ts.end}
              </Button>,
            ],
          ]}
        />
      </GroupBox>
      <GroupBox title={t.twoFactor.title}>
        <div className={s.twoFactor}>
          <Pattern />
          <div className={s.twoFactorText}>
            <p>{t.twoFactor.intro}</p>
            <p className={s.dim}>{t.twoFactor.patternNote}</p>
            <div className={s.inline}>
              <TextField
                label={t.twoFactor.code}
                inline
                mono
                width={116}
                maxLength={6}
                inputMode="numeric"
                placeholder={t.twoFactor.codeHint}
                value={code}
                onChange={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
                data-2fa-code="true"
              />
              <Button
                size="small"
                disabled={code.length !== 6}
                onClick={() => void notAvailable(t.twoFactor.feature)}
                data-2fa-confirm="true"
              >
                {t.twoFactor.confirm}
              </Button>
            </div>
          </div>
        </div>
      </GroupBox>
      <GroupBox title={t.ipList.title}>
        <div className={s.inline} data-ip-list="empty">
          <Badge tone="muted">{t.ipList.empty}</Badge>
          <span className={s.dim}>{t.ipList.help}</span>
        </div>
        <div className={s.inline}>
          <TextField aria-label={t.ipList.add} mono width={170} placeholder={t.ipList.placeholder} disabled />
          <Button size="small" onClick={() => void notAvailable(t.ipList.feature)} data-ip-add="true">
            {t.ipList.add}
          </Button>
        </div>
      </GroupBox>
    </>
  );
}

/** "Darstellung und Ton": values of this device, applied at once (PLAN 9.20). */
export function DisplayPage() {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const volume = useAudioStore((state) => state.volume);
  const muted = useAudioStore((state) => state.muted);
  const prefs = usePrefsStore();
  const d = t.display;
  const percent = Math.round(volume * 100);
  return (
    <div className={s.page}>
      <p className={s.note}>{d.note}</p>
      <GroupBox title={d.theme}>
        <div className={s.themes} role="radiogroup" aria-label={d.themeAria}>
          {THEMES.map((name) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={theme === name}
              className={cx(s.themeCard, theme === name && s.themeCardOn)}
              onClick={() => setTheme(name)}
              data-theme-card={name}
            >
              <ThemeScope theme={name} className={s.themePreview}>
                <span className={s.previewTitle}>{d.previewTitle}</span>
                <span className={s.previewBody}>
                  <span>{d.previewText}</span>
                  <span className={s.previewButton}>{d.previewButton}</span>
                </span>
              </ThemeScope>
              <span className={s.themeName}>
                {de.themes[name]}
                {theme === name ? ` (${d.active})` : ''}
              </span>
            </button>
          ))}
        </div>
      </GroupBox>
      <GroupBox title={d.sound}>
        <div className={s.settings}>
          <div className={s.setting}>
            <span className={s.settingLabel}>{d.volume}</span>
            <span className={s.sliderRow}>
              <Slider
                aria-label={d.volume}
                value={percent}
                min={0}
                max={100}
                step={5}
                width={170}
                onChange={(value) => useAudioStore.getState().setVolume(value / 100)}
              />
              <span className={s.sliderValue} data-display-volume={percent}>
                {d.volumeValue(percent)}
              </span>
            </span>
          </div>
          <div className={s.setting}>
            <span className={s.settingLabel}>{d.soundOn}</span>
            <Toggle
              on={!muted}
              onChange={(on) => useAudioStore.getState().setMuted(!on)}
              label={d.soundOn}
              testId="sound"
            />
          </div>
        </div>
      </GroupBox>
      <GroupBox title={d.quality}>
        <div className={s.inline} role="radiogroup" aria-label={d.quality}>
          {QUALITY_LEVELS.map((level) => (
            <Radio
              key={level}
              name="settings-quality"
              label={d.qualities[level]}
              checked={prefs.quality === level}
              onChange={() => prefs.setQuality(level)}
              data-quality={level}
            />
          ))}
        </div>
        <p className={s.dim}>{d.qualityHelp}</p>
      </GroupBox>
      <GroupBox title={d.motion}>
        <div className={s.settings}>
          <div className={s.setting}>
            <span className={s.settingText}>
              <span className={s.settingLabel}>{d.reduced}</span>
              <span className={s.dim}>{d.reducedHelp}</span>
            </span>
            <Toggle
              on={prefs.motionReduced}
              onChange={(on) => prefs.setReducedMotion(on)}
              label={d.reduced}
              testId="reduced-motion"
            />
          </div>
          <div className={s.setting}>
            <span className={s.settingText}>
              <span className={s.settingLabel}>{de.screensaver.setting}</span>
              <span className={s.dim}>{de.screensaver.help}</span>
            </span>
            <Toggle
              on={prefs.screensaver}
              onChange={(on) => prefs.setScreensaver(on)}
              label={de.screensaver.setting}
              testId="screensaver"
            />
          </div>
          <div className={s.setting}>
            <span className={s.settingLabel}>{d.fontSize}</span>
            <span className={s.inline} role="radiogroup" aria-label={d.fontSize}>
              {FONT_SCALES.map((scale) => (
                <Radio
                  key={scale}
                  name="settings-font"
                  label={d.fontValue(scale)}
                  checked={prefs.fontScale === scale}
                  onChange={() => prefs.setFontScale(scale)}
                  data-font-scale={scale}
                />
              ))}
            </span>
          </div>
          <div className={s.setting}>
            <span className={s.settingLabel}>{d.language}</span>
            <Select
              aria-label={d.language}
              value="de"
              options={[
                { value: 'de', label: d.german },
                { value: 'en', label: d.english, disabled: true },
              ]}
              onChange={() => undefined}
              width={170}
            />
          </div>
        </div>
      </GroupBox>
    </div>
  );
}

/** The file as it would be written with the current values (PLAN 9.20). */
export function ConfigPage() {
  const draft = useSettingsStore((state) => state.draft);
  const [copied, setCopied] = useState(false);
  const lines = renderConfig(PARSED_CONFIG, draft);
  const changed = lines.filter((line) => line.changed).length;
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(`${lines.map((line) => line.text).join('\n')}\n`);
    } catch {
      /* no clipboard in this context: the text stays selectable */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className={s.configPage}>
      <div className={s.inline}>
        <Button size="small" onClick={() => void copy()} data-config-copy="true">
          {copied ? t.config.copied : t.config.copy}
        </Button>
        <Badge tone={changed ? 'warn' : 'muted'}>
          {changed ? t.config.changed(changed) : t.config.unchanged}
        </Badge>
        <span className={s.dim}>{t.config.note}</span>
      </div>
      <pre className={s.config} tabIndex={0} aria-label={t.config.aria} data-config-view="true">
        {lines.map((line, i) => (
          <span
            key={i}
            className={cx(s.configLine, line.changed && s.configChanged)}
            data-config-line={line.changed ? 'changed' : undefined}
          >
            <span className={s.lineNo}>{i + 1}</span>
            <span className={s.lineText}>
              <CodeLine text={line.text} kind="yaml" />
            </span>
            {'\n'}
          </span>
        ))}
      </pre>
    </div>
  );
}
