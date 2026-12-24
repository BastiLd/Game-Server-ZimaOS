'use client';

import { useRef, useState } from 'react';
import { PLAYERS } from '@/config/brand';
import { fmtClockShort, fmtDate } from '@/data/time';
import type { ForumData, ForumMember, ForumPost, ForumSection, ForumTopic } from '@/data/types';
import { de } from '@/i18n/de';
import { ask, showInfo, showPanel } from '@/os/dialogs';
import { openCase } from '@/os/entries';
import { logAudit } from '@/state/audit';
import { useForumStore } from '@/state/forum';
import { Badge, Button, Icon, Radio, Select, TextArea, TextField } from '@/ui';
import { SkinHead } from '../shared/SkinHead';
import { Marked, Picture, PostText, plainText } from './markup';
import s from './forum.module.css';

const t = de.forum;
export const TOPICS_PER_PAGE = 5;
const stamp = (at: number): string => `${fmtDate(at)} ${fmtClockShort(at)}`;

export interface PageProps {
  data: ForumData;
  go: (url: string) => void;
}

/** A link inside the forum: a button that navigates the browser of the window. */
function Link({
  to,
  go,
  children,
  strong,
}: {
  to: string;
  go: (url: string) => void;
  children: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <a
      href={to}
      className={strong ? s.linkStrong : s.link}
      onClick={(event) => {
        event.preventDefault();
        go(to);
      }}
      data-forum-link={to}
    >
      {children}
    </a>
  );
}

const lastPost = (topic: ForumTopic): ForumPost | undefined => topic.posts[topic.posts.length - 1];
const byLastPost = (a: ForumTopic, b: ForumTopic): number => (lastPost(b)?.at ?? 0) - (lastPost(a)?.at ?? 0);

function Crumbs({ go, items }: { go: (url: string) => void; items: Array<{ label: string; to?: string }> }) {
  return (
    <nav className={s.crumbs} aria-label={t.section.crumbHome}>
      {items.map((item, i) => (
        <span key={i}>
          {i ? <span aria-hidden="true"> › </span> : null}
          {item.to ? (
            <Link to={item.to} go={go}>
              {item.label}
            </Link>
          ) : (
            <span aria-current="page">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function HomePage({ data, go }: PageProps) {
  return (
    <>
      <h2 className={s.h2}>{t.home.title}</h2>
      <table className={s.table} aria-label={t.home.tableAria}>
        <thead>
          <tr>
            <th scope="col">{t.home.section}</th>
            <th scope="col" className={s.num}>
              {t.home.topics}
            </th>
            <th scope="col" className={s.num}>
              {t.home.posts}
            </th>
            <th scope="col">{t.home.last}</th>
          </tr>
        </thead>
        <tbody>
          {data.sections.map((section) => {
            const topics = data.topics.filter((topic) => topic.sectionId === section.id);
            const posts = topics.reduce((sum, topic) => sum + topic.posts.length, 0);
            const newest = [...topics].sort(byLastPost)[0];
            const last = newest ? lastPost(newest) : undefined;
            const access = t.access[section.access];
            return (
              <tr key={section.id} data-forum-section={section.id}>
                <th scope="row">
                  <span className={s.sectionName}>
                    {section.access === 'staff-only' ? <Icon name="lock" size={16} /> : null}
                    <Link to={`/bereich/${section.id}`} go={go} strong>
                      {section.name}
                    </Link>
                    {access ? <Badge tone="muted">{access}</Badge> : null}
                  </span>
                  <span className={s.dim}>{section.description}</span>
                </th>
                <td className={s.num}>{topics.length}</td>
                <td className={s.num}>{posts}</td>
                <td>
                  {newest && last ? (
                    <>
                      <Link to={`/thema/${newest.id}`} go={go}>
                        {t.home.lastLine(newest.title)}
                      </Link>
                      <span className={s.dim}>{t.home.by(last.author, stamp(last.at))}</span>
                    </>
                  ) : (
                    <span className={s.dim}>{t.home.none}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

export function SectionPage({
  data,
  go,
  section,
  page,
}: PageProps & { section: ForumSection; page: number }) {
  const topics = data.topics
    .filter((topic) => topic.sectionId === section.id)
    .sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || byLastPost(a, b));
  const pages = Math.max(1, Math.ceil(topics.length / TOPICS_PER_PAGE));
  const current = Math.max(1, Math.min(pages, page));
  const shown = topics.slice((current - 1) * TOPICS_PER_PAGE, current * TOPICS_PER_PAGE);
  const ts = t.section;
  const access = t.access[section.access];
  return (
    <>
      <Crumbs go={go} items={[{ label: ts.crumbHome, to: '/' }, { label: section.name }]} />
      <div className={s.headRow}>
        <h2 className={s.h2}>
          {section.access === 'staff-only' ? <Icon name="lock" size={16} /> : null} {section.name}
        </h2>
        {access ? <Badge tone="muted">{access}</Badge> : null}
        <span className={s.grow} />
        <Button size="small" onClick={() => go(`/neu?bereich=${section.id}`)} data-forum-new="true">
          {ts.newTopic}
        </Button>
      </div>
      <p className={s.dim}>{section.description}</p>
      {shown.length ? (
        <table className={s.table} aria-label={ts.tableAria(section.name)}>
          <thead>
            <tr>
              <th scope="col">{ts.topic}</th>
              <th scope="col">{ts.author}</th>
              <th scope="col" className={s.num}>
                {ts.replies}
              </th>
              <th scope="col" className={s.num}>
                {ts.views}
              </th>
              <th scope="col">{ts.last}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((topic) => {
              const last = lastPost(topic);
              return (
                <tr key={topic.id} data-forum-topic={topic.id}>
                  <th scope="row">
                    <span className={s.sectionName}>
                      <Link to={`/thema/${topic.id}`} go={go} strong>
                        {topic.title}
                      </Link>
                      {topic.pinned ? <Badge tone="info">{ts.pinned}</Badge> : null}
                      {topic.closed ? <Badge tone="muted">{ts.closed}</Badge> : null}
                      {topic.fresh ? <Badge tone="ok">{ts.fresh}</Badge> : null}
                      {topic.status ? <Badge tone="warn">{topic.status}</Badge> : null}
                    </span>
                  </th>
                  <td>
                    <Link to={`/profil/${topic.author}`} go={go}>
                      {topic.author}
                    </Link>
                  </td>
                  <td className={s.num}>{topic.posts.length - 1}</td>
                  <td className={s.num}>{topic.views}</td>
                  <td>
                    {last ? <span className={s.dim}>{t.home.by(last.author, stamp(last.at))}</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className={s.dim}>{ts.empty}</p>
      )}
      <nav className={s.pager} aria-label={ts.pagesAria}>
        <Button
          size="small"
          disabled={current <= 1}
          onClick={() => go(`/bereich/${section.id}?seite=${current - 1}`)}
          data-forum-page="prev"
        >
          {ts.prev}
        </Button>
        <span data-forum-pages={`${current}/${pages}`}>{ts.page(current, pages)}</span>
        <Button
          size="small"
          disabled={current >= pages}
          onClick={() => go(`/bereich/${section.id}?seite=${current + 1}`)}
          data-forum-page="next"
        >
          {ts.next}
        </Button>
      </nav>
    </>
  );
}

function reportPost(author: string): void {
  const tr = t.report;
  const reasons = Object.entries(tr.reasons);
  function Body({ close }: { close: (result?: string) => void }) {
    const [reason, setReason] = useState(reasons[0]?.[0] ?? '');
    const [note, setNote] = useState('');
    return (
      <div className={s.report}>
        <p>{tr.intro(author)}</p>
        <div role="radiogroup" aria-label={tr.reason} className={s.reasons}>
          {reasons.map(([id, label]) => (
            <Radio
              key={id}
              name="forum-report-reason"
              label={label}
              checked={reason === id}
              onChange={() => setReason(id)}
              data-report-reason={id}
            />
          ))}
        </div>
        <TextArea label={tr.note} rows={2} value={note} onChange={setNote} />
        <div className={s.reportActions}>
          <Button onClick={() => close('sent')} data-report-send="true">
            {tr.send}
          </Button>
          <Button onClick={() => close()}>{de.common.cancel}</Button>
        </div>
      </div>
    );
  }
  void showPanel({
    title: tr.title,
    icon: 'warning',
    width: 380,
    testId: 'forum-report',
    render: (close) => <Body close={close} />,
  }).then((result) => {
    if (result === 'sent') void showInfo(tr.done, tr.doneTitle);
  });
}

function MoveTopic({
  data,
  topic,
  close,
}: {
  data: ForumData;
  topic: ForumTopic;
  close: (result?: string) => void;
}) {
  const [sectionId, setSectionId] = useState(topic.sectionId);
  return (
    <div className={s.report}>
      <Select
        label={t.topic.moveTo}
        value={sectionId}
        options={data.sections.map((section) => ({ value: section.id, label: section.name }))}
        onChange={setSectionId}
        width="100%"
      />
      <div className={s.reportActions}>
        <Button
          disabled={sectionId === topic.sectionId}
          onClick={() => close(sectionId)}
          data-forum-move="true"
        >
          {t.topic.mod.move}
        </Button>
        <Button onClick={() => close()}>{de.common.cancel}</Button>
      </div>
    </div>
  );
}

export function TopicPage({ data, go, topic, needle }: PageProps & { topic: ForumTopic; needle?: string }) {
  const local = useForumStore((state) => state.posts[topic.id]);
  const addPost = useForumStore((state) => state.addPost);
  const [draft, setDraft] = useState('');
  const areaRef = useRef<HTMLTextAreaElement | null>(null);
  const section = data.sections.find((entry) => entry.id === topic.sectionId);
  const posts = [...topic.posts, ...(local ?? [])];
  const member = (name: string): ForumMember | undefined => data.members.find((entry) => entry.name === name);
  const tt = t.topic;

  const focusEditor = (): void => {
    const area = areaRef.current;
    area?.scrollIntoView({ block: 'nearest' });
    area?.focus();
  };
  /** Wraps the selection (or a sample word) in the marks of a format. */
  const format = (kind: keyof typeof tt.tools): void => {
    const area = areaRef.current;
    const from = area?.selectionStart ?? draft.length;
    const to = area?.selectionEnd ?? draft.length;
    const picked = draft.slice(from, to) || tt.samples[kind];
    const lineStart = from === 0 || draft[from - 1] === '\n' ? '' : '\n';
    const insert =
      kind === 'bold'
        ? `**${picked}**`
        : kind === 'italic'
          ? `*${picked}*`
          : kind === 'code'
            ? `\`${picked}\``
            : kind === 'quote'
              ? `${lineStart}> ${picked}\n`
              : `${lineStart}- ${picked}\n`;
    setDraft(draft.slice(0, from) + insert + draft.slice(to));
    area?.focus();
  };
  const quote = (entry: ForumPost): void => {
    const first = plainText(entry.text).slice(0, 140);
    setDraft(
      (current) =>
        `${current}${current && !current.endsWith('\n') ? '\n' : ''}> ${tt.wrote(entry.author)} ${first}\n\n`,
    );
    focusEditor();
  };
  const moderate = async (action: keyof typeof tt.mod): Promise<void> => {
    const change = useForumStore.getState().moderate;
    if (action === 'pin') {
      change(topic.id, { pinned: !topic.pinned });
      logAudit(topic.pinned ? de.audit.topicUnpinned : de.audit.topicPinned, topic.title);
    } else if (action === 'close') {
      change(topic.id, { closed: !topic.closed });
      logAudit(topic.closed ? de.audit.topicOpened : de.audit.topicClosed, topic.title);
    } else if (action === 'move') {
      const sectionId = await showPanel({
        title: tt.moveTitle,
        icon: 'forum',
        width: 340,
        testId: 'forum-move',
        render: (close) => <MoveTopic data={data} topic={topic} close={close} />,
      });
      if (!sectionId || sectionId === topic.sectionId) return;
      change(topic.id, { sectionId });
      logAudit(de.audit.topicMoved, topic.title);
    } else {
      if ((await ask(tt.removeAsk(topic.title), { title: tt.removeTitle, danger: true })) !== 'yes') return;
      go(`/bereich/${topic.sectionId}`);
      change(topic.id, { removed: true });
      logAudit(de.audit.topicRemoved, topic.title);
    }
  };
  const send = (): void => {
    const text = draft.trim();
    if (!text) return;
    addPost(topic.id, text);
    setDraft('');
  };

  return (
    <>
      <Crumbs
        go={go}
        items={[
          { label: t.section.crumbHome, to: '/' },
          { label: section?.name ?? '', to: `/bereich/${topic.sectionId}` },
          { label: topic.title },
        ]}
      />
      {topic.linkedCase ? (
        <aside className={s.staffBox} data-forum-staffbox={topic.linkedCase}>
          <Icon name="lock" size={16} />
          <span className={s.staffText}>
            <span className={s.dimOn}>{tt.staffBox}</span>
            <span>
              {tt.linked} <code className={s.code}>{topic.linkedCase}</code>
            </span>
          </span>
          <Button size="small" onClick={() => void openCase(topic.linkedCase ?? '')} data-forum-case="true">
            {tt.openCase}
          </Button>
        </aside>
      ) : null}
      <div className={s.headRow}>
        <h2 className={s.h2} data-forum-title="true">
          {topic.title}
        </h2>
        {topic.pinned ? <Badge tone="info">{t.section.pinned}</Badge> : null}
        {topic.closed ? <Badge tone="muted">{t.section.closed}</Badge> : null}
        {topic.status ? <Badge tone="warn">{topic.status}</Badge> : null}
      </div>
      <div className={s.modBar} role="toolbar" aria-label={tt.modAria}>
        <span className={s.dim}>{tt.modAria}:</span>
        {Object.entries(tt.mod).map(([id, label]) => (
          <Button
            key={id}
            size="small"
            onClick={() => void moderate(id as keyof typeof tt.mod)}
            data-forum-mod={id}
          >
            {id === 'pin' && topic.pinned
              ? tt.modOff.pin
              : id === 'close' && topic.closed
                ? tt.modOff.close
                : label}
          </Button>
        ))}
      </div>
      <div className={s.posts}>
        {posts.map((entry, i) => {
          const author = member(entry.author);
          const isLocal = entry.id.startsWith('local-');
          return (
            <article
              key={entry.id}
              className={s.post}
              data-forum-post={entry.id}
              data-forum-author={entry.author}
            >
              <div className={s.postSide}>
                {author ? <SkinHead skin={author.skin} name={author.name} size={48} /> : null}
                <Link to={`/profil/${entry.author}`} go={go} strong>
                  {entry.author}
                </Link>
                {author ? (
                  <Badge tone={author.banned ? 'danger' : author.staff ? 'info' : 'muted'}>
                    {author.rank}
                  </Badge>
                ) : null}
                {author ? (
                  <span className={s.dim}>
                    {tt.postCount(author.posts + (author.name === PLAYERS.admin ? (local?.length ?? 0) : 0))}
                  </span>
                ) : null}
              </div>
              <div className={s.postMain}>
                <div className={s.postHead}>
                  <time>{stamp(entry.at)}</time>
                  {isLocal ? <Badge tone="ok">{tt.local}</Badge> : null}
                  <span className={s.grow} />
                  <span className={s.dim}>{tt.postNumber(i + 1)}</span>
                </div>
                <PostText text={entry.text} needle={needle} />
                {entry.pictures?.length ? (
                  <div className={s.pictures}>
                    {entry.pictures.map((seed, n) => (
                      <figure key={seed} className={s.figure}>
                        <Picture seed={seed} label={tt.picture(n + 1, topic.title)} />
                        <figcaption className={s.dim}>{tt.pictureNote}</figcaption>
                      </figure>
                    ))}
                  </div>
                ) : null}
                {author?.signature ? <p className={s.signature}>{author.signature}</p> : null}
                <div className={s.postActions}>
                  <Button
                    size="small"
                    disabled={topic.closed}
                    onClick={() => quote(entry)}
                    data-forum-quote="true"
                  >
                    {tt.quote}
                  </Button>
                  <Button size="small" onClick={() => reportPost(entry.author)} data-forum-report="true">
                    {tt.report}
                  </Button>
                  <Button size="small" disabled={topic.closed} onClick={focusEditor} data-forum-reply="true">
                    {tt.reply}
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {topic.closed ? (
        <p className={s.closedNote} data-forum-closed="true">
          <Icon name="lock" size={16} /> {tt.closedNote}
        </p>
      ) : (
        <section className={s.editor} aria-label={tt.editor}>
          <h3 className={s.h3}>{tt.editor}</h3>
          <div className={s.editorTools} role="toolbar" aria-label={tt.toolsAria}>
            {(Object.keys(tt.tools) as Array<keyof typeof tt.tools>).map((kind) => (
              <Button key={kind} size="small" onClick={() => format(kind)} data-forum-format={kind}>
                {tt.tools[kind]}
              </Button>
            ))}
          </div>
          <TextArea
            ref={areaRef}
            aria-label={tt.editorAria}
            rows={4}
            value={draft}
            placeholder={tt.editorPlaceholder}
            onChange={setDraft}
            data-forum-editor="true"
          />
          <div className={s.editorActions}>
            <Button onClick={send} disabled={!draft.trim()} data-forum-send="true">
              {tt.send}
            </Button>
          </div>
        </section>
      )}
    </>
  );
}

export function ProfilePage({ data, go, name }: PageProps & { name: string }) {
  const member = data.members.find((entry) => entry.name === name);
  const tp = t.profile;
  if (!member)
    return (
      <>
        <h2 className={s.h2}>{tp.title(name)}</h2>
        <p>{tp.unknown}</p>
      </>
    );
  const topics = data.topics.filter((topic) => topic.author === member.name);
  return (
    <>
      <Crumbs
        go={go}
        items={[
          { label: t.section.crumbHome, to: '/' },
          { label: t.members.title, to: '/mitglieder' },
          { label: member.name },
        ]}
      />
      <div className={s.profile} data-forum-profile={member.name}>
        <SkinHead skin={member.skin} name={member.name} size={96} />
        <div>
          <h2 className={s.h2}>{tp.title(member.name)}</h2>
          {member.banned ? <p className={s.banned}>{tp.banned}</p> : null}
          <dl className={s.facts}>
            <dt>{tp.rank}</dt>
            <dd>
              <Badge tone={member.banned ? 'danger' : member.staff ? 'info' : 'muted'}>{member.rank}</Badge>
            </dd>
            <dt>{tp.posts}</dt>
            <dd>{member.posts}</dd>
            <dt>{tp.since}</dt>
            <dd>{fmtDate(member.memberSince)}</dd>
            <dt>{tp.signature}</dt>
            <dd>{member.signature}</dd>
          </dl>
        </div>
      </div>
      <h3 className={s.h3}>{tp.topics}</h3>
      {topics.length ? (
        <ul className={s.plainList}>
          {topics.map((topic) => (
            <li key={topic.id}>
              <Link to={`/thema/${topic.id}`} go={go}>
                {topic.title}
              </Link>{' '}
              <span className={s.dim}>{stamp(topic.createdAt)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.dim}>{tp.noTopics}</p>
      )}
    </>
  );
}

export function MembersPage({ data, go }: PageProps) {
  const tm = t.members;
  const members = [...data.members].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return (
    <>
      <div className={s.headRow}>
        <h2 className={s.h2}>{tm.title}</h2>
        <span className={s.dim} data-forum-members={members.length}>
          {tm.count(members.length)}
        </span>
      </div>
      <table className={s.table} aria-label={tm.tableAria}>
        <thead>
          <tr>
            <th scope="col">{tm.name}</th>
            <th scope="col">{tm.rank}</th>
            <th scope="col" className={s.num}>
              {tm.posts}
            </th>
            <th scope="col">{tm.since}</th>
          </tr>
        </thead>
        <tbody>
          {members.map((member) => (
            <tr key={member.uuid}>
              <th scope="row">
                <span className={s.sectionName}>
                  <SkinHead skin={member.skin} name={member.name} size={24} />
                  <Link to={`/profil/${member.name}`} go={go} strong>
                    {member.name}
                  </Link>
                </span>
              </th>
              <td>
                <Badge tone={member.banned ? 'danger' : member.staff ? 'info' : 'muted'}>{member.rank}</Badge>
              </td>
              <td className={s.num}>{member.posts}</td>
              <td>{fmtDate(member.memberSince)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function NewTopicPage({ data, go, sectionId }: PageProps & { sectionId: string }) {
  const addTopic = useForumStore((state) => state.addTopic);
  const [section, setSection] = useState(
    data.sections.some((entry) => entry.id === sectionId) ? sectionId : 'allgemeines',
  );
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const tn = t.newTopic;
  const ready = Boolean(title.trim() && text.trim());
  return (
    <>
      <Crumbs go={go} items={[{ label: t.section.crumbHome, to: '/' }, { label: tn.title }]} />
      <h2 className={s.h2}>{tn.title}</h2>
      <div className={s.form}>
        <Select
          label={tn.section}
          value={section}
          options={data.sections.map((entry) => ({ value: entry.id, label: entry.name }))}
          onChange={setSection}
          width={260}
        />
        <TextField
          label={tn.heading}
          block
          value={title}
          maxLength={80}
          placeholder={tn.headingPlaceholder}
          onChange={setTitle}
          data-forum-new-title="true"
        />
        <TextArea
          label={tn.text}
          rows={6}
          value={text}
          placeholder={tn.textPlaceholder}
          onChange={setText}
          data-forum-new-text="true"
        />
        <p className={s.dim}>{ready ? tn.hint : tn.needBoth}</p>
        <div className={s.editorActions}>
          <Button
            disabled={!ready}
            onClick={() => go(`/thema/${addTopic(section, title.trim(), text.trim())}`)}
            data-forum-create="true"
          >
            {tn.create}
          </Button>
          <Button onClick={() => go(`/bereich/${section}`)}>{tn.cancel}</Button>
        </div>
      </div>
    </>
  );
}

export function SearchPage({ data, go, query }: PageProps & { query: string }) {
  const needle = query.trim().toLowerCase();
  const tr = t.results;
  const hits = needle
    ? data.topics.flatMap((topic) => {
        const inTitle = topic.title.toLowerCase().includes(needle);
        const post = topic.posts.find((entry) => plainText(entry.text).toLowerCase().includes(needle));
        if (!inTitle && !post) return [];
        const plain = post ? plainText(post.text) : plainText(topic.posts[0]?.text ?? '');
        const at = Math.max(0, plain.toLowerCase().indexOf(needle) - 50);
        return [
          {
            topic,
            excerpt: `${at ? '… ' : ''}${plain.slice(at, at + 170)}${plain.length > at + 170 ? ' …' : ''}`,
            author: post?.author ?? topic.author,
          },
        ];
      })
    : [];
  return (
    <>
      <h2 className={s.h2}>{tr.title(query.trim())}</h2>
      {!needle ? (
        <p className={s.dim}>{tr.empty}</p>
      ) : hits.length ? (
        <>
          <p className={s.dim} data-forum-hits={hits.length}>
            {tr.count(hits.length)}
          </p>
          <ul className={s.results}>
            {hits.map(({ topic, excerpt, author }) => (
              <li key={topic.id} data-forum-hit={topic.id}>
                <a
                  href={`/thema/${topic.id}`}
                  className={s.linkStrong}
                  onClick={(event) => {
                    event.preventDefault();
                    go(`/thema/${topic.id}?q=${encodeURIComponent(query.trim())}`);
                  }}
                >
                  <Marked text={topic.title} needle={needle} />
                </a>
                <p className={s.excerpt}>
                  <Marked text={excerpt} needle={needle} />
                </p>
                <span className={s.dim}>{t.home.by(author, stamp(topic.createdAt))}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p data-forum-hits="0">{tr.none}</p>
      )}
    </>
  );
}

export function HelpPage() {
  return (
    <>
      <h2 className={s.h2}>{t.help.title}</h2>
      <ul className={s.list}>
        {t.help.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </>
  );
}

export function ErrorPage({
  kind,
  host,
  go,
}: {
  kind: 'missing' | 'offline';
  host?: string;
  go: (url: string) => void;
}) {
  const missing = kind === 'missing';
  return (
    <div className={s.errorPage} data-forum-error={kind}>
      <p className={s.errorCode} aria-hidden="true">
        {missing ? '404' : '!'}
      </p>
      <h2 className={s.h2}>{missing ? t.notFound.title : t.offline.title}</h2>
      <p>{missing ? t.notFound.text : t.offline.text(host ?? '')}</p>
      <Button onClick={() => go('/')} data-forum-home="true">
        {missing ? t.notFound.back : t.offline.back}
      </Button>
    </div>
  );
}
