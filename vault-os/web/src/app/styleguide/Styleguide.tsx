'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState, type CSSProperties } from 'react';
import { engine, play, SOUND_IDS, useAudioStore, type SoundId } from '@/audio/engine';
import { BODYCAM_BRAND, OS_NAME, SERVER_NAME, THEMES, type ThemeName } from '@/config/brand';
import { de } from '@/i18n/de';
import { useThemeStore } from '@/theme/store';
import { ThemeScope, useTheme } from '@/theme/ThemeProvider';
import {
  Badge,
  Balloon,
  Button,
  Checkbox,
  ConsoleBlock,
  ContextMenu,
  Dialog,
  GroupBox,
  Icon,
  ICON_NAMES,
  IconGrid,
  Led,
  ListView,
  MenuBar,
  NumberStepper,
  Panel,
  PasswordField,
  ProgressBar,
  Radio,
  Select,
  Slider,
  Table,
  Tabs,
  TextArea,
  TextField,
  TimeField,
  Tooltip,
  TreeView,
  Window,
  type Column,
  type MenuEntry,
} from '@/ui';
import st from './styleguide.module.css';

const t = de.styleguide;

const SWATCHES = [
  '--c-desktop',
  '--c-face',
  '--c-text',
  '--c-field',
  '--c-title-active',
  '--c-title-inactive',
  '--c-select-bg',
  '--c-error',
  '--c-warn',
  '--c-ok',
  '--c-console-bg',
  '--c-console-text',
  '--c-paper',
  '--c-tooltip-bg',
  '--c-accent-1',
  '--c-accent-2',
  '--c-accent-3',
  '--c-accent-4',
];

interface Witness {
  name: string;
  status: string;
  distance: number;
  sight: string;
  muted?: boolean;
}
const WITNESSES: Witness[] = [
  { name: 'SpielerY', status: 'Blick Nordwest', distance: 4.2, sight: 'frei' },
  { name: 'SpielerZ', status: 'SNEAKING', distance: 21.3, sight: 'Wand dazwischen' },
  {
    name: 'SpielerA',
    status: 'außerhalb der Hörweite',
    distance: 74.0,
    sight: 'Wand dazwischen',
    muted: true,
  },
  { name: 'ADMIN_01', status: 'VANISHED', distance: 90.0, sight: 'Wand dazwischen', muted: true },
];
const WITNESS_COLUMNS: Array<Column<Witness>> = [
  { key: 'name', title: t.colPlayer, sortValue: (r) => r.name, render: (r) => r.name },
  { key: 'status', title: t.colStatus, sortValue: (r) => r.status, render: (r) => r.status },
  {
    key: 'distance',
    title: t.colDistance,
    align: 'right',
    sortValue: (r) => r.distance,
    render: (r) => `${r.distance.toLocaleString('de-DE', { minimumFractionDigits: 1 })} Blöcke`,
  },
  { key: 'sight', title: t.colSight, sortValue: (r) => r.sight, render: (r) => r.sight },
];

const MENUS: Array<{ id: string; label: string; items: MenuEntry[] }> = [
  {
    id: 'file',
    label: t.menuFile,
    items: [
      { id: 'open', label: t.menuOpen, shortcut: 'Strg+O' },
      { id: 'print', label: t.menuPrint, disabled: true },
      {
        id: 'export',
        label: t.menuExport,
        children: [
          { id: 'pdf', label: t.menuExportPdf },
          { id: 'video', label: t.menuExportVideo, disabled: true },
        ],
      },
      { id: 'sep', separator: true },
      { id: 'close', label: t.menuClose, shortcut: 'Alt+F4' },
    ],
  },
  {
    id: 'view',
    label: t.menuView,
    items: [
      { id: 'zoom', label: t.menuZoom },
      { id: 'scan', label: t.menuScanlines, checked: true },
    ],
  },
  { id: 'help', label: t.menuHelp, items: [{ id: 'about', label: t.menuAbout }] },
];

function Section({ title, wide, children }: { title: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <Panel className={`${st.section} ${wide ? st.wide : ''}`}>
      <h2>{title}</h2>
      {children}
    </Panel>
  );
}

function ThemeSwitch() {
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const icons = { realistic: 'themeRealistic', watercolor: 'themeWatercolor', pixel: 'themePixel' } as const;
  return (
    <span className={st.segment} role="group" aria-label={de.themes.label}>
      {THEMES.map((name) => (
        <Button key={name} pressed={theme === name} onClick={() => setTheme(name)} data-theme-button={name}>
          <Icon name={icons[name]} size={16} />
          {de.themes[name]}
        </Button>
      ))}
    </span>
  );
}

function IconsSection() {
  return (
    <Section title={t.icons} wide>
      <div className={st.icons}>
        {ICON_NAMES.map((name) => (
          <div key={name} className={st.iconCell}>
            <span className={st.iconPair}>
              <Icon name={name} size={64} />
              <Icon name={name} size={32} />
              <Icon name={name} size={16} />
            </span>
            <span>{name}</span>
          </div>
        ))}
      </div>
    </Section>
  );
}

function SoundsSection() {
  const theme = useTheme();
  const volume = useAudioStore((s) => s.volume);
  const muted = useAudioStore((s) => s.muted);
  const [peak, setPeak] = useState<string | null>(null);
  return (
    <Section title={t.soundsTitle} wide>
      <p style={{ marginBottom: 10 }}>{t.soundsHint}</p>
      <div className={st.row}>
        <span>{de.sounds.volume}</span>
        <Slider
          aria-label={de.sounds.volume}
          value={Math.round(volume * 100)}
          onChange={(v) => useAudioStore.getState().setVolume(v / 100)}
        />
        <Checkbox
          label={de.sounds.mute}
          checked={muted}
          onChange={(v) => useAudioStore.getState().setMuted(v)}
        />
        <Button
          data-measure="true"
          sound={null}
          onClick={async () => {
            const all = await engine.measureAll();
            const max = Math.max(...all.map((m) => m.peak));
            setPeak(max.toLocaleString('de-DE', { maximumFractionDigits: 3 }));
          }}
        >
          {t.measure}
        </Button>
        {peak ? <span data-peak={peak}>{t.measureResult(peak)}</span> : null}
      </div>
      <div className={st.sounds}>
        {SOUND_IDS.map((id: SoundId) => (
          <Button key={id} sound={null} data-sound={id} onClick={() => play(id, { theme })}>
            {de.sounds[id]}
          </Button>
        ))}
      </div>
    </Section>
  );
}

/** Every component once; rendered for the global theme or inside a ThemeScope. */
function Sampler({ compact }: { compact?: boolean }) {
  const [checks, setChecks] = useState({ a: true, b: false });
  const [radio, setRadio] = useState('freeze');
  const [user, setUser] = useState('ADMIN_01');
  const [radius, setRadius] = useState(128);
  const [player, setPlayer] = useState('all');
  const [time, setTime] = useState(17 * 3600 + 20 * 60);
  const [speed, setSpeed] = useState(40);
  const [selected, setSelected] = useState<string | null>('SpielerZ');
  const [treeSel, setTreeSel] = useState<string | null>('sub1');
  const [ctx, setCtx] = useState<{ x: number; y: number } | null>(null);
  const [balloon, setBalloon] = useState(true);

  return (
    <div className={st.sections}>
      <Section title={t.colors}>
        <div className={st.swatches}>
          {SWATCHES.map((name) => (
            <div key={name} className={st.swatch}>
              <span className={st.swatchChip} style={{ background: `var(${name})` }} />
              <span>{name.replace('--c-', '')}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title={t.fonts}>
        <div className={st.fontRow}>
          <span>{t.fontUi}</span>
          <span style={{ fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-ui)' }}>{t.fontSample}</span>
          <span>{t.fontTitle}</span>
          <span
            style={{
              fontFamily: 'var(--font-title)',
              fontSize: 'var(--fs-title)',
              fontWeight: 'var(--fw-title)' as CSSProperties['fontWeight'],
            }}
          >{`${OS_NAME} // ${SERVER_NAME}`}</span>
          <span>{t.fontButton}</span>
          <span style={{ fontFamily: 'var(--font-button)', fontSize: 'var(--fs-button)' }}>
            {de.common.ok} · {de.common.cancel} · {de.common.apply}
          </span>
          <span>{t.fontDoc}</span>
          <span style={{ fontFamily: 'var(--font-doc)', fontSize: 'var(--fs-doc)' }}>{t.fontSample}</span>
          <span>{t.fontMono}</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-mono)' }}>
            [00:33:39] &lt;SpielerY&gt; gib her
          </span>
          <span>{t.fontNote}</span>
          <span style={{ fontFamily: 'var(--font-note)', fontSize: 'calc(var(--fs-ui) + 8px)' }}>
            {BODYCAM_BRAND} – Rückweg versperrt!
          </span>
        </div>
      </Section>

      <Section title={t.buttons}>
        <div className={st.row}>
          <Button>{t.btnNormal}</Button>
          <Button isDefault>{t.btnDefault}</Button>
          <Button pressed>{t.btnPressed}</Button>
          <Button disabled>{t.btnDisabled}</Button>
        </div>
        <div className={st.row}>
          <Button danger>{t.btnDanger}</Button>
          <Button danger disabled>
            {t.btnDanger}
          </Button>
          <Button size="small">{de.common.search}</Button>
          <Button size="icon" aria-label={de.common.search}>
            <Icon name="search" size={16} />
          </Button>
        </div>
      </Section>

      <Section title={t.inputs}>
        <div className={st.row} style={{ alignItems: 'flex-start' }}>
          <div className={st.col}>
            <Checkbox
              label={t.checkA}
              checked={checks.a}
              onChange={(v) => setChecks((c) => ({ ...c, a: v }))}
            />
            <Checkbox
              label={t.checkB}
              checked={checks.b}
              onChange={(v) => setChecks((c) => ({ ...c, b: v }))}
            />
            <Checkbox label={t.checkC} checked disabled />
          </div>
          <div className={st.col} role="radiogroup" aria-label={t.groupTitle}>
            <Radio
              label={t.radioA}
              name={`mode-${compact ? 'c' : 'f'}`}
              checked={radio === 'freeze'}
              onChange={() => setRadio('freeze')}
            />
            <Radio
              label={t.radioB}
              name={`mode-${compact ? 'c' : 'f'}`}
              checked={radio === 'room'}
              onChange={() => setRadio('room')}
            />
            <Radio label={t.radioC} name={`mode-${compact ? 'c' : 'f'}`} disabled />
          </div>
        </div>
        <div className={st.row}>
          <TextField label={t.user} inline value={user} onChange={setUser} width={150} />
          <PasswordField label={t.password} inline defaultValue="geheim" width={130} />
        </div>
        <div className={st.row}>
          <TextField aria-label={t.disabledField} value={t.disabledField} disabled width={150} readOnly />
          <NumberStepper
            label={t.radius}
            value={radius}
            onChange={setRadius}
            min={16}
            max={256}
            step={16}
            width={90}
          />
          <TimeField label={t.time} value={time} onChange={setTime} />
        </div>
        <div className={st.row}>
          <Select
            label={t.player}
            value={player}
            onChange={setPlayer}
            width={170}
            options={[
              { value: 'all', label: t.allPlayers },
              { value: 'a', label: 'SpielerA' },
              { value: 'x', label: 'SpielerX' },
              { value: 'y', label: 'SpielerY' },
              { value: 'z', label: 'SpielerZ' },
            ]}
          />
          <span>{t.speed}</span>
          <Slider aria-label={t.speed} value={speed} onChange={setSpeed} />
        </div>
        <TextArea aria-label={t.reason} defaultValue={t.reasonValue} rows={2} />
      </Section>

      <Section title={t.progress}>
        <div className={st.fontRow}>
          <span>{t.progressBlocks}</span>
          <ProgressBar label={t.progressLabel} value={62} />
          <span>{t.progressSmooth}</span>
          <ProgressBar label={t.progressLabel} value={38} variant="smooth" />
          <span>{t.progressBusy}</span>
          <ProgressBar label={t.progressLabel} />
        </div>
      </Section>

      <Section title={t.tabs}>
        <Tabs
          tabs={[
            { id: 'a', label: t.tabA, content: <p>{t.tabAText}</p> },
            { id: 'b', label: t.tabB, content: <p>{t.tabBText}</p> },
            { id: 'c', label: t.tabC, content: <p>{t.tabCText}</p> },
          ]}
        />
      </Section>

      <Section title={t.list}>
        <ListView
          aria-label={t.list}
          columns={WITNESS_COLUMNS}
          rows={WITNESSES}
          rowKey={(r) => r.name}
          selectedKey={selected}
          onSelect={(r) => setSelected(r.name)}
          isMuted={(r) => Boolean(r.muted)}
          style={{ height: 150 }}
        />
      </Section>

      <Section title={t.tree}>
        <TreeView
          aria-label={t.tree}
          selectedId={treeSel}
          onSelect={(n) => setTreeSel(n.id)}
          defaultExpanded={['batch']}
          style={{ height: 150 }}
          nodes={[
            {
              id: 'batch',
              label: '#BATCH-4410-QTY64 (64 Diamanten)',
              icon: 'folder',
              children: [
                { id: 'sub1', label: '#BATCH-4410-SUB1-QTY10 – SpielerX, 00:12:31', icon: 'file' },
                { id: 'rest', label: '#BATCH-4410-QTY54 – Rest', icon: 'file' },
              ],
            },
            { id: 'dna', label: '#DNA-88492 (Eisenschaufel)', icon: 'file' },
          ]}
        />
      </Section>

      <Section title={t.table}>
        <Table
          head={['Zeit', 'Ereignis', 'Akteur']}
          rows={[
            ['00:30:12.337', 'Aus Truhe genommen', 'SpielerX'],
            ['00:33:40.412', 'Item gedroppt (Taste Q)', 'SpielerX'],
            ['00:33:42.540', 'Item aufgehoben', 'SpielerY'],
          ]}
        />
      </Section>

      <Section title={t.menus}>
        <Panel variant="sunken" flush style={{ marginBottom: 10 }}>
          <MenuBar menus={MENUS} />
        </Panel>
        <div className={st.row}>
          <Button
            data-ctx="true"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setCtx({ x: rect.left, y: rect.bottom + 2 });
            }}
          >
            {t.contextBtn}
          </Button>
          <Tooltip text={t.tooltipText}>
            <Button size="small">
              <Led /> {t.tooltipTarget}
            </Button>
          </Tooltip>
        </div>
        {ctx ? (
          <ContextMenu
            x={ctx.x}
            y={ctx.y}
            onClose={() => setCtx(null)}
            items={[
              { id: 'open', label: t.ctxOpen },
              { id: 'props', label: t.ctxProps },
              { id: 'rename', label: t.ctxRename, disabled: true },
              { id: 'sep', separator: true },
              { id: 'arrange', label: t.ctxArrange },
              { id: 'refresh', label: t.ctxRefresh },
            ]}
          />
        ) : null}
      </Section>

      <Section title={t.groups}>
        <GroupBox title={t.groupTitle} style={{ marginBottom: 10 }}>
          <div className={st.row} style={{ marginBottom: 0 }}>
            <Panel>{t.panelRaised}</Panel>
            <Panel variant="sunken">{t.panelSunken}</Panel>
            <Panel variant="field">{t.panelField}</Panel>
          </div>
        </GroupBox>
        <div className={st.row}>
          <Badge brackets>{t.badgeListener}</Badge>
          <Badge tone="info">{t.badgeVanished}</Badge>
          <Badge tone="muted">{t.badgeSneaking}</Badge>
          <Badge tone="danger">{t.badgeActive}</Badge>
          <Badge tone="ok">{t.badgeOnline}</Badge>
        </div>
        <div className={st.row}>
          {balloon ? (
            <Balloon
              title={t.balloonTitle}
              icon={<Icon name="alarms" size={16} />}
              onClose={() => setBalloon(false)}
            >
              {t.balloonText}
            </Balloon>
          ) : (
            <Button onClick={() => setBalloon(true)}>{t.balloon}</Button>
          )}
          <div className={st.scrollDemo} aria-label={t.scroll} tabIndex={0}>
            <div className={st.scrollInner}>{t.scroll}</div>
          </div>
        </div>
      </Section>

      <Section title={t.console}>
        <ConsoleBlock style={{ height: 150 }}>
          {`[00:33:05] [VOICE] SpielerX spricht 7 s (in Hoerweite: SpielerY, SpielerZ)
[00:33:12] <SpielerX> was war das
[00:33:21] <SpielerX> der weg ist zu!!
[00:33:25] <SpielerY> hab dir doch gesagt, das hier ist nicht sicher
[00:36:12] [SERVER] SpielerX wurde von ADMIN_01 festgesetzt`}
        </ConsoleBlock>
      </Section>

      <Section title={t.windows} wide>
        <div className={st.winDemo}>
          <Window
            title={t.winActive}
            icon={<Icon name="tracker" size={16} />}
            resizable
            onClose={() => undefined}
            onMinimize={() => undefined}
            onMaximize={() => undefined}
            onResizeStart={() => undefined}
            menuBar={<MenuBar menus={MENUS} />}
            status={[t.winStatus, t.winStatusRight]}
            style={{ width: compact ? 340 : 420, height: 190 }}
          >
            <Panel variant="field" style={{ height: '100%' }}>
              {t.winBody}
            </Panel>
          </Window>
          <Window
            title={t.winInactive}
            icon={<Icon name="chat" size={16} />}
            active={false}
            onClose={() => undefined}
            onMinimize={() => undefined}
            onMaximize={() => undefined}
            style={{ width: compact ? 300 : 340, height: 150 }}
          >
            <Panel variant="field" style={{ height: '100%' }}>
              {t.winBodyInactive}
            </Panel>
          </Window>
        </div>
      </Section>

      <Section title={t.dialogs} wide>
        <div className={st.dialogs}>
          <Dialog kind="info" title={t.dlgInfoTitle} message={t.dlgInfo} onClose={() => undefined} />
          <Dialog kind="warning" title={t.dlgWarnTitle} message={t.dlgWarn} onClose={() => undefined} />
          <Dialog
            kind="error"
            title={t.dlgErrorTitle}
            message={t.dlgError}
            detail={t.dlgErrorDetail}
            onClose={() => undefined}
          />
          <Dialog
            kind="question"
            title={t.dlgQuestionTitle}
            message={t.dlgQuestion}
            onClose={() => undefined}
            buttons={[
              { id: 'yes', label: de.common.yes, isDefault: true },
              { id: 'no', label: de.common.no },
              { id: 'cancel', label: de.common.cancel },
            ]}
          />
        </div>
      </Section>

      {compact ? null : (
        <Section title={t.cursors}>
          <div className={st.row}>
            <Panel variant="sunken" className={st.cursorBox} style={{ cursor: 'var(--cursor-default)' }}>
              {t.cursorDefault}
            </Panel>
            <Panel variant="sunken" className={st.cursorBox} style={{ cursor: 'var(--cursor-pointer)' }}>
              {t.cursorPointer}
            </Panel>
            <Panel variant="sunken" className={st.cursorBox} style={{ cursor: 'var(--cursor-wait)' }}>
              {t.cursorWait}
            </Panel>
          </div>
        </Section>
      )}

      {compact ? null : (
        <Section title={`${t.icons} – ${de.common.open}`}>
          <IconGrid
            items={[
              { id: 'archive', icon: 'archive', label: 'ARCHIV_2026.exe' },
              { id: 'replay', icon: 'replay', label: 'REPLAY.exe' },
              { id: 'trash', icon: 'trashFull', label: 'Papierkorb' },
            ]}
            selectedIds={['replay']}
          />
        </Section>
      )}
    </div>
  );
}

export function Styleguide() {
  const params = useSearchParams();
  const initialView = params.get('view');
  const [view, setView] = useState<'all' | 'compare' | 'icons'>(
    initialView === 'compare' || initialView === 'icons' ? initialView : 'all',
  );
  const screenFx = useThemeStore((s) => s.screenFx);

  useEffect(() => {
    // Lets the check script measure the sounds without a UI detour.
    (window as unknown as { __vaultAudio?: typeof engine }).__vaultAudio = engine;
  }, []);

  return (
    <main className={st.page}>
      <Panel className={st.header}>
        <h1>
          {OS_NAME} – {t.title}
        </h1>
        <ThemeSwitch />
        <span className={st.segment} role="group" aria-label={t.title}>
          <Button pressed={view === 'all'} onClick={() => setView('all')}>
            {t.viewAll}
          </Button>
          <Button pressed={view === 'compare'} onClick={() => setView('compare')}>
            {t.viewCompare}
          </Button>
          <Button pressed={view === 'icons'} onClick={() => setView('icons')}>
            {t.viewIcons}
          </Button>
        </span>
        <Checkbox
          label={de.themes.screenFx}
          checked={screenFx}
          onChange={(v) => useThemeStore.getState().setScreenFx(v)}
        />
        <p className={st.intro}>{t.intro}</p>
      </Panel>

      {view === 'all' ? (
        <>
          <Sampler />
          <div className={st.sections} style={{ marginTop: 16 }}>
            <IconsSection />
            <SoundsSection />
          </div>
        </>
      ) : null}

      {view === 'icons' ? (
        <div className={st.sections}>
          <IconsSection />
        </div>
      ) : null}

      {view === 'compare' ? (
        <div className={st.compare}>
          {THEMES.map((name: ThemeName) => (
            <ThemeScope key={name} theme={name} className={st.compareCol}>
              <Sampler compact />
            </ThemeScope>
          ))}
        </div>
      ) : null}
    </main>
  );
}
