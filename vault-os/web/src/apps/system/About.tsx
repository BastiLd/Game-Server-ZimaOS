'use client';

import { useRef, useState } from 'react';
import { ALPHA_LABEL, OS_NAME } from '@/config/brand';
import { LIVE } from '@/config/live';
import { LICENSES, type LicenseRow } from '@/data/licenses.generated';
import { de } from '@/i18n/de';
import { live } from '@/i18n/p13/live';
import { useLiveServer } from '@/live/server';
import { AppFrame, useFrame } from '@/os/AppFrame';
import { openExternal, PREVIEW_LINKS } from '@/os/links';
import { useSystemStore } from '@/state/system';
import { Button, Icon, ListView } from '@/ui';
import type { AppWindowProps } from '../registry';
import s from './system.module.css';

const t = de.about;
/** Five clicks on the logo within this time show the blue screen (PLAN 9.23). */
const CRASH_CLICKS = 5;
const CRASH_WINDOW_MS = 2000;

/** ÜBER VAULT-OS 95 (PLAN 9.23): logo, version, server, licence list from package.json. (Opus 5.5) */
export default function About(_props: AppWindowProps) {
  const frame = useFrame();
  const [licenses, setLicenses] = useState(false);
  const clicks = useRef<number[]>([]);
  // (Opus 5.6) On a real server: what is installed there, and none of the notes about the preview.
  const server = useLiveServer((state) => state.server);
  const version = LIVE ? live.about.version(server?.plugin ?? '') : t.version;

  const onLogo = () => {
    const now = performance.now();
    clicks.current = [...clicks.current.filter((at) => now - at < CRASH_WINDOW_MS), now];
    if (clicks.current.length >= CRASH_CLICKS) {
      clicks.current = [];
      useSystemStore.getState().crash();
    }
  };

  return (
    <AppFrame scroll={false} status={[version]}>
      {licenses ? (
        <div className={s.fill} data-about-licenses="true">
          <strong>{t.licensesTitle}</strong>
          <span className={s.dim}>{t.licensesIntro}</span>
          <ListView<LicenseRow>
            className={s.licenses}
            aria-label={t.licensesTitle}
            rows={[...LICENSES]}
            rowKey={(row) => row.name}
            columns={[
              { key: 'name', title: t.columns.name, render: (row) => row.name },
              { key: 'version', title: t.columns.version, render: (row) => row.version },
              { key: 'license', title: t.columns.license, render: (row) => row.license },
              { key: 'kind', title: t.columns.kind, render: (row) => (row.font ? t.kindFont : t.kindCode) },
            ]}
          />
          <div className={s.row}>
            <span className={s.spacer} />
            <Button onClick={() => setLicenses(false)}>{de.common.back}</Button>
            <Button isDefault onClick={frame.onClose}>
              {de.common.ok}
            </Button>
          </div>
        </div>
      ) : (
        <div className={s.about}>
          <button
            type="button"
            className={s.logoButton}
            aria-label={t.logoAria}
            onClick={onLogo}
            data-about-logo="true"
          >
            <Icon name="start" size={64} />
          </button>
          <h2 className={s.aboutName}>{OS_NAME}</h2>
          <p className={s.aboutLine}>{version}</p>
          {LIVE ? null : (
            <p className={s.aboutLine} data-alpha-label="about">
              {ALPHA_LABEL}
            </p>
          )}
          <p className={s.aboutLine}>{LIVE ? live.about.server(server?.name ?? '') : t.server}</p>
          <p className={s.aboutLine}>{LIVE ? live.about.truth : t.fiction}</p>
          <p className={s.aboutLegal} data-legal="about">
            {de.alpha.mojang}
          </p>
          {PREVIEW_LINKS.community ? (
            <p className={s.aboutLine}>
              {de.alpha.community}:{' '}
              <a
                href={PREVIEW_LINKS.community}
                target="_blank"
                rel="noopener noreferrer"
                data-link="community"
                onClick={(event) => {
                  event.preventDefault();
                  openExternal(PREVIEW_LINKS.community ?? '');
                }}
              >
                {PREVIEW_LINKS.community}
              </a>
            </p>
          ) : null}
          {PREVIEW_LINKS.contact ? (
            <p className={s.aboutLine}>
              {de.alpha.contact}:{' '}
              <a href={PREVIEW_LINKS.contact} data-link="contact">
                {PREVIEW_LINKS.contact.replace(/^mailto:/, '')}
              </a>
            </p>
          ) : null}
          <span className={s.spacer} />
          <div className={s.row}>
            <Button onClick={() => setLicenses(true)} data-about-licenses-button="true">
              {t.licenses}
            </Button>
            <Button isDefault onClick={frame.onClose}>
              {de.common.ok}
            </Button>
          </div>
        </div>
      )}
    </AppFrame>
  );
}
