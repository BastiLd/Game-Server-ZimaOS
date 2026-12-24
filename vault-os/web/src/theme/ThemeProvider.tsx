'use client';

import { createContext, useContext, useEffect, type ReactNode } from 'react';
import type { ThemeName } from '@/config/brand';
import { useThemeStore } from './store';
import { usePrefsStore } from '@/state/prefs';

const ScopeContext = createContext<ThemeName | null>(null);

/** Theme of the nearest scope, or the global theme. Components use this hook. */
export function useTheme(): ThemeName {
  const scoped = useContext(ScopeContext);
  const global = useThemeStore((s) => s.theme);
  return scoped ?? global;
}

/** Gives a subtree its own theme (used by the comparison on /styleguide). */
export function ThemeScope({
  theme,
  children,
  className,
}: {
  theme: ThemeName;
  children: ReactNode;
  className?: string;
}) {
  return (
    <ScopeContext.Provider value={theme}>
      <div data-theme={theme} className={className}>
        {children}
      </div>
    </ScopeContext.Provider>
  );
}

/** SVG filters used by the watercolor theme (rough brush edges). Rendered once. */
function FilterDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
      <defs>
        <filter id="fx-wc-rough" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.035"
            numOctaves="2"
            seed="88492"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="4"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        {/* (Opus 5.6) Small controls: 5 % of a 20 px box is 1 px, which cut off their coloured edges. */}
        <filter id="fx-wc-rough-small" x="-30%" y="-40%" width="160%" height="180%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.035"
            numOctaves="2"
            seed="88492"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="4"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <filter id="fx-wc-rough-strong" x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="3" seed="4912" result="noise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="8"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <filter id="fx-wc-ink" x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
          {/* blur + alpha threshold turns the pixel staircase into a rounded pen stroke */}
          <feGaussianBlur in="SourceGraphic" stdDeviation="0.55" result="soft" />
          <feColorMatrix
            in="soft"
            type="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 7 -2.6"
            result="round"
          />
          <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="7" result="noise" />
          <feDisplacementMap in="round" in2="noise" scale="1.3" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="fx-wc-bleed" x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="21" result="noise" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="3.2"
            xChannelSelector="R"
            yChannelSelector="G"
            result="d"
          />
          <feGaussianBlur in="d" stdDeviation="0.55" />
        </filter>
      </defs>
    </svg>
  );
}

/** Applies the stored theme on the client and plays the switch effect. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useThemeStore((s) => s.theme);
  const changeId = useThemeStore((s) => s.changeId);
  const hydrate = useThemeStore((s) => s.hydrate);

  useEffect(() => {
    hydrate();
    usePrefsStore.getState().hydrate();
  }, [hydrate]);

  return (
    <>
      <FilterDefs />
      {children}
      {/* The overlay replays its CSS animation on every change (new key) and ends fully transparent. */}
      {changeId > 0 ? <div key={changeId} className="theme-fx" data-kind={theme} aria-hidden="true" /> : null}
    </>
  );
}
