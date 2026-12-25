'use client';

import { useState } from 'react';
import { THEMES } from '@/config/brand';
import { LIVE } from '@/config/live';
import { useAudioStore } from '@/audio/engine';
import { PARSED_CONFIG, SETTINGS, type SettingsPage } from '@/data/settings/schema';
import { renderConfig } from '@/data/settings/yaml';
import { de } from '@/i18n/de';
import { FONT_SCALES, QUALITY_LEVELS, usePrefsStore } from '@/state/prefs';
import { useSettingsStore } from '@/state/settings';
import { ThemeScope } from '@/theme/ThemeProvider';
import { useThemeStore } from '@/theme/store';
import { Badge, Button, GroupBox, Radio, Slider, cx } from '@/ui';
import { CodeLine } from '../shared/Code';
import { Toggle } from '../shared/Toggle';
import { SecurityExtras } from './Security';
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
      {/* (Opus 5.6) The interface for a real server has no 3D yet. */}
      {LIVE ? null : (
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
      )}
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
            <span data-display-language="de">{d.german}</span>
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
