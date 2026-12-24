'use client';

import { useState, type FormEvent } from 'react';
import { PLAYERS, SERVER_NAME } from '@/config/brand';
import { useQuery } from '@/data';
import type { ForumData } from '@/data/types';
import { de } from '@/i18n/de';
import { AppFrame } from '@/os/AppFrame';
import { moderated, useForumStore } from '@/state/forum';
import { Button, ProgressBar, TextField } from '@/ui';
import type { AppWindowProps } from '../registry';
import {
  ErrorPage,
  HelpPage,
  HomePage,
  MembersPage,
  NewTopicPage,
  ProfilePage,
  SearchPage,
  SectionPage,
  TopicPage,
} from './pages';
import s from './forum.module.css';

const t = de.forum;
const ORIGIN = 'http://forum.eichenhain.lan';
const RULES = '/thema/serverregeln';

/** What the address bar accepts: a path, or a full address of the forum. Other hosts stay offline. */
function resolve(input: string): { path: string } | { host: string } {
  const text = input.trim();
  if (text === '' || text.startsWith('/')) return { path: text || '/' };
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `http://${text}`);
    if (url.host === new URL(ORIGIN).host) return { path: `${url.pathname}${url.search}` };
    return { host: url.host };
  } catch {
    return { host: text };
  }
}

function Page({ data, url, go }: { data: ForumData; url: string; go: (url: string) => void }) {
  if (url.startsWith('offline:')) return <ErrorPage kind="offline" host={url.slice(8)} go={go} />;
  const parsed = new URL(url, ORIGIN);
  const parts = parsed.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const [first, second] = parts;
  if (!first) return <HomePage data={data} go={go} />;
  if (first === 'bereich' && second) {
    const section = data.sections.find((entry) => entry.id === second);
    if (section)
      return (
        <SectionPage
          data={data}
          go={go}
          section={section}
          page={Number(parsed.searchParams.get('seite')) || 1}
        />
      );
  }
  if (first === 'thema' && second) {
    const topic = data.topics.find((entry) => entry.id === second);
    if (topic)
      return (
        <TopicPage
          key={topic.id}
          data={data}
          go={go}
          topic={topic}
          needle={parsed.searchParams.get('q') ?? undefined}
        />
      );
  }
  if (first === 'profil' && second) return <ProfilePage data={data} go={go} name={second} />;
  if (first === 'mitglieder' && !second) return <MembersPage data={data} go={go} />;
  if (first === 'hilfe' && !second) return <HelpPage />;
  if (first === 'neu' && !second)
    return <NewTopicPage data={data} go={go} sectionId={parsed.searchParams.get('bereich') ?? ''} />;
  if (first === 'suche' && !second)
    return <SearchPage data={data} go={go} query={parsed.searchParams.get('q') ?? ''} />;
  return <ErrorPage kind="missing" go={go} />;
}

/** FORUM in the VAULT-BROWSER (PLAN 9.19). */
export default function Forum({ params }: AppWindowProps) {
  const forum = useQuery('forum', (p) => p.getForum());
  const localTopics = useForumStore((state) => state.topics);
  const changes = useForumStore((state) => state.changes);
  const [history, setHistory] = useState<{ stack: string[]; index: number }>({
    stack: [params.url?.startsWith('/') ? params.url : '/'],
    index: 0,
  });
  const [draft, setDraft] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const url = history.stack[history.index] ?? '/';
  const address = url.startsWith('offline:') ? `http://${url.slice(8)}/` : `${ORIGIN}${url}`;

  const go = (next: string): void => {
    setDraft(null);
    setHistory((current) => {
      if (current.stack[current.index] === next) return current;
      const stack = [...current.stack.slice(0, current.index + 1), next];
      return { stack, index: stack.length - 1 };
    });
  };
  const step = (delta: number): void => {
    setDraft(null);
    setHistory((current) => ({
      ...current,
      index: Math.max(0, Math.min(current.stack.length - 1, current.index + delta)),
    }));
  };
  const submitAddress = (event: FormEvent): void => {
    event.preventDefault();
    const target = resolve(draft ?? address);
    go('path' in target ? target.path : `offline:${target.host}`);
  };
  const submitSearch = (event: FormEvent): void => {
    event.preventDefault();
    go(`/suche?q=${encodeURIComponent(query.trim())}`);
  };

  const data: ForumData | null = forum.data
    ? { ...forum.data, topics: moderated([...forum.data.topics, ...localTopics], changes) }
    : null;
  const nav: Array<{ id: keyof typeof t.nav; to: string }> = [
    { id: 'home', to: '/' },
    { id: 'rules', to: RULES },
    { id: 'members', to: '/mitglieder' },
    { id: 'reports', to: '/bereich/meldungen' },
    { id: 'staff', to: '/bereich/staff' },
  ];

  return (
    <AppFrame
      title={t.windowTitle(SERVER_NAME)}
      scroll={false}
      state={forum.state}
      onRetry={forum.reload}
      status={[forum.busy ? t.browser.loading : t.browser.done, address]}
      emptyIcon="forum"
    >
      <div className={s.browser}>
        <div className={s.chrome}>
          <div className={s.navRow} role="toolbar" aria-label={t.browser.toolbarAria}>
            <Button size="small" onClick={() => step(-1)} disabled={history.index === 0} data-browser="back">
              {t.browser.back}
            </Button>
            <Button
              size="small"
              onClick={() => step(1)}
              disabled={history.index >= history.stack.length - 1}
              data-browser="forward"
            >
              {t.browser.forward}
            </Button>
            <Button size="small" onClick={forum.reload} data-browser="reload">
              {t.browser.reload}
            </Button>
            <Button size="small" onClick={() => go('/')} data-browser="home">
              {t.browser.home}
            </Button>
            <form className={s.addressForm} onSubmit={submitAddress}>
              <TextField
                aria-label={t.browser.address}
                mono
                block
                value={draft ?? address}
                onChange={setDraft}
                spellCheck={false}
                data-browser-address="true"
              />
              <Button size="small" type="submit" data-browser="go">
                {t.browser.go}
              </Button>
            </form>
          </div>
          <div className={s.bookmarks} role="toolbar" aria-label={t.browser.bookmarksAria}>
            <span className={s.tab} aria-current="page">
              {t.browser.tab}
            </span>
            <Button size="small" onClick={() => go('/')} data-bookmark="forum">
              {t.browser.bookmarks.forum}
            </Button>
            <Button size="small" onClick={() => go(RULES)} data-bookmark="rules">
              {t.browser.bookmarks.rules}
            </Button>
            <Button size="small" onClick={() => go('/hilfe')} data-bookmark="help">
              {t.browser.bookmarks.help}
            </Button>
          </div>
          {forum.busy ? <ProgressBar value={60} label={t.browser.loading} /> : null}
        </div>
        <div className={s.viewport} key={url} data-forum-url={url} tabIndex={0}>
          <div className={s.site}>
            <header className={s.siteHead}>
              <div className={s.banner}>
                <span className={s.bannerTitle}>{t.banner(SERVER_NAME)}</span>
                <span className={s.bannerSub}>{t.bannerSub}</span>
              </div>
              <div className={s.siteTools}>
                <form className={s.searchForm} onSubmit={submitSearch} role="search">
                  <TextField
                    aria-label={t.search}
                    value={query}
                    placeholder={t.searchPlaceholder}
                    onChange={setQuery}
                    width={190}
                    data-forum-search="true"
                  />
                  <Button size="small" type="submit" data-forum-search-go="true">
                    {t.searchGo}
                  </Button>
                </form>
                <span className={s.signedIn} data-forum-user={PLAYERS.admin}>
                  {t.signedIn(PLAYERS.admin, t.roleAdmin)}
                </span>
              </div>
              <nav className={s.siteNav} aria-label={t.navAria}>
                {nav.map((item) => (
                  <Button
                    key={item.id}
                    size="small"
                    pressed={url === item.to}
                    onClick={() => go(item.to)}
                    data-forum-nav={item.id}
                  >
                    {t.nav[item.id]}
                  </Button>
                ))}
              </nav>
            </header>
            <main className={s.content}>{data ? <Page data={data} url={url} go={go} /> : null}</main>
            <footer className={s.siteFoot}>
              <span>{t.footer}</span>
              <span>{t.footerNote}</span>
            </footer>
          </div>
        </div>
      </div>
    </AppFrame>
  );
}
