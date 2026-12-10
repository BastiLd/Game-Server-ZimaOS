'use client';

import { CHIP_CHOICES, outOfRange, type SettingDef } from '@/data/settings/schema';
import { sameValue, type ConfigScalar, type ConfigValue } from '@/data/settings/yaml';
import { de } from '@/i18n/de';
import { useSettingsStore } from '@/state/settings';
import { Button, Icon, NumberStepper, Select, Slider, TextField, Tooltip, cx } from '@/ui';
import { Toggle } from '../shared/Toggle';
import s from './settings.module.css';

const t = de.settings;
const AXES = ['x', 'y', 'z'] as const;

function Chips({ def, value }: { def: SettingDef; value: string[] }) {
  const setValue = useSettingsStore((state) => state.setValue);
  const label = (t.items[def.key] ?? t.fallback).label;
  const rest = (CHIP_CHOICES[def.key] ?? []).filter((name) => !value.includes(name));
  return (
    <div className={s.chips} data-setting-chips={def.key}>
      {value.length ? (
        value.map((name) => (
          <span key={name} className={s.chip}>
            <span className={s.chipText}>{name}</span>
            <Button
              size="icon"
              className={s.chipX}
              aria-label={t.chipRemove(name)}
              onClick={() =>
                setValue(
                  def.key,
                  value.filter((entry) => entry !== name),
                )
              }
              data-chip-remove={name}
            >
              ×
            </Button>
          </span>
        ))
      ) : (
        <span className={s.dim}>{t.chipsEmpty}</span>
      )}
      {rest.length ? (
        <Select
          aria-label={t.chipAddAria(label)}
          value=""
          options={[{ value: '', label: t.chipAdd }, ...rest.map((name) => ({ value: name, label: name }))]}
          onChange={(name) => {
            if (name) setValue(def.key, [...value, name]);
          }}
          width={190}
        />
      ) : null}
    </div>
  );
}

function Control({ def, value }: { def: SettingDef; value: ConfigValue }) {
  const setValue = useSettingsStore((state) => state.setValue);
  const item = t.items[def.key] ?? t.fallback;
  const unit = 'unit' in item ? item.unit : undefined;
  if (def.control === 'switch')
    return (
      <Toggle
        on={value === true}
        onChange={(on) => setValue(def.key, on)}
        label={item.label}
        disabled={def.locked}
        testId={def.key}
      />
    );
  if (def.control === 'number' && typeof value === 'number')
    return (
      <span className={s.numberRow}>
        <NumberStepper
          aria-label={item.label}
          value={value}
          min={def.min}
          max={def.max}
          clampInput={false}
          invalid={outOfRange(def, value)}
          width={76}
          disabled={def.locked}
          onChange={(next) => setValue(def.key, next)}
        />
        {unit ? <span className={s.unit}>{unit}</span> : null}
      </span>
    );
  if (def.control === 'slider' && typeof value === 'number')
    return (
      <span className={s.sliderRow}>
        <Slider
          aria-label={item.label}
          value={value}
          min={def.min ?? 0}
          max={def.max ?? 100}
          step={def.key.endsWith('-ms') ? 50 : def.key.endsWith('seconds') ? 10 : 1}
          width={150}
          disabled={def.locked}
          onChange={(next) => setValue(def.key, next)}
        />
        <span className={s.sliderValue}>
          {value} {unit}
        </span>
      </span>
    );
  if (def.control === 'select' && typeof value === 'string')
    return (
      <Select
        aria-label={item.label}
        value={value}
        options={(def.choices ?? []).map((choice) => ({ value: choice, label: t.modes[choice] ?? choice }))}
        onChange={(next) => setValue(def.key, next)}
        width={250}
        disabled={def.locked}
      />
    );
  if (def.control === 'chips' && Array.isArray(value)) return <Chips def={def} value={value} />;
  if (def.control === 'coords' && typeof value === 'object' && !Array.isArray(value)) {
    const map = value as Record<string, ConfigScalar>;
    return (
      <span className={s.coords}>
        <span className={s.dim}>
          {t.coordWorld}: {String(map.world ?? '')}
        </span>
        {AXES.map((axis) => (
          <NumberStepper
            key={axis}
            label={axis.toUpperCase()}
            aria-label={t.coordAria(axis.toUpperCase())}
            value={Number(map[axis] ?? 0)}
            min={-30000}
            max={30000}
            width={72}
            onChange={(next) => setValue(def.key, { ...map, [axis]: next })}
          />
        ))}
      </span>
    );
  }
  return (
    <TextField
      aria-label={item.label}
      value={value === 'forever' ? t.forever : String(value)}
      width={190}
      readOnly
      disabled
    />
  );
}

/** One setting: label with short help, its key in small monospace type and the control. */
export function SettingRow({ def }: { def: SettingDef }) {
  const value = useSettingsStore((state) => state.draft[def.key]) ?? def.value;
  const saved = useSettingsStore((state) => state.saved[def.key]);
  const item = t.items[def.key] ?? t.fallback;
  const lock = 'lock' in item ? item.lock : undefined;
  const wrong = outOfRange(def, value);
  const changed = !sameValue(value, saved);
  const wide = def.control === 'chips' || def.control === 'coords';
  return (
    <div
      className={cx(s.setting, wide && s.settingWide, changed && s.settingChanged)}
      data-setting={def.key}
      data-setting-changed={changed ? 'true' : undefined}
      data-setting-invalid={wrong ? 'true' : undefined}
    >
      <div className={s.settingText}>
        <Tooltip text={def.locked ? `${item.help}\n${lock ?? t.locked}` : item.help}>
          <span className={s.settingLabel} tabIndex={0}>
            {def.locked ? <Icon name="lock" size={16} /> : null}
            {item.label}
          </span>
        </Tooltip>
        <code className={s.settingKey}>{def.key}</code>
      </div>
      <div className={s.settingControl}>
        <Control def={def} value={value} />
        {def.min !== undefined && def.max !== undefined && !def.locked ? (
          <span className={cx(s.range, wrong && s.rangeWrong)} role={wrong ? 'alert' : undefined}>
            {wrong ? t.rangeError(def.min, def.max) : t.range(def.min, def.max)}
            {def.key === 'lockdown.auto-release-minutes' ? `, ${t.never}` : ''}
          </span>
        ) : null}
      </div>
    </div>
  );
}
