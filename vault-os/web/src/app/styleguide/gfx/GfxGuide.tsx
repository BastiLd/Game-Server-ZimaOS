'use client';

// (Opus 5.5) The route /styleguide/gfx (PLAN 12.3 and 12.10), only in development: one row
// per theme with the sample canvas and the sliders of its post chain.
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { THEMES, type ThemeName } from '@/config/brand';
import { de } from '@/i18n/de';
import { usePrefsStore } from '@/state/prefs';
import { POST_TUNING, type PostTune } from '@/theme/gfx/post/config';
import st from './gfx.module.css';

const t = de.gfx;

const GfxCanvas = dynamic(() => import('./GfxCanvas'), {
  ssr: false,
  loading: () => <p className={st.loading}>{t.loading}</p>,
});

const defaults = (theme: ThemeName): PostTune =>
  Object.fromEntries(POST_TUNING[theme].map((param) => [param.key, param.value]));

/** Decimal comma and only the digits the step needs (PLAN 9.24). */
function show(value: number, step: number): string {
  const digits = step >= 1 ? 0 : Math.min(3, String(step).split('.')[1]?.length ?? 0);
  return value.toFixed(digits).replace('.', ',');
}

function Row({ theme, still }: { theme: ThemeName; still: boolean }) {
  const [tune, setTune] = useState<PostTune>(() => defaults(theme));
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const params = POST_TUNING[theme];
  return (
    <section className={st.row} data-theme-block={theme}>
      <h2>{de.themes[theme]}</h2>
      <div className={st.layout}>
        <figure className={st.figure}>
          <div className={st.canvas} data-gfx-canvas={theme} data-gfx-ready={ready ? 'true' : undefined}>
            <GfxCanvas theme={theme} tune={tune} still={still} onReady={onReady} />
          </div>
          <figcaption>{t.objects}</figcaption>
        </figure>
        <fieldset className={st.sliders}>
          {params.map((param) => {
            const value = tune[param.key] ?? param.value;
            const id = `gfx-${theme}-${param.key}`;
            return (
              <div key={param.key} className={st.slider}>
                <label htmlFor={id}>{t.params[param.key] ?? param.key}</label>
                <input
                  id={id}
                  type="range"
                  min={param.min}
                  max={param.max}
                  step={param.step}
                  value={value}
                  data-gfx-param={param.key}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    setTune((before) => ({ ...before, [param.key]: next }));
                  }}
                />
                <output htmlFor={id}>{show(value, param.step)}</output>
              </div>
            );
          })}
          <button type="button" className={st.reset} onClick={() => setTune(defaults(theme))}>
            {t.reset}
          </button>
        </fieldset>
      </div>
    </section>
  );
}

export function GfxGuide() {
  const params = useSearchParams();
  const only = params.get('only');
  const still = usePrefsStore((prefs) => prefs.motionReduced);
  const themes = useMemo(() => THEMES.filter((theme) => !only || theme === only), [only]);
  if (process.env.NODE_ENV !== 'development') {
    return (
      <main className={st.root}>
        <h1>{t.title}</h1>
        <p>{t.devOnly}</p>
      </main>
    );
  }
  return (
    <main className={st.root}>
      <h1>{t.title}</h1>
      <p>{t.intro}</p>
      {themes.map((theme) => (
        <Row key={theme} theme={theme} still={still} />
      ))}
    </main>
  );
}
