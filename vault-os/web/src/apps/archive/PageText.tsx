'use client';

// Reading mode (PLAN 10.4): the same PageSpec the canvas draws, as HTML with headings and
// tables, selectable and readable by screen readers.
import { chatWords, pageTitle } from '@/archive3d/pages/words';
import { fmtCoordsAuto, fmtDecimal } from '@/data/format';
import { fmtClock, fmtDate, fmtDateTime } from '@/data/time';
import type { ArchiveFile, PageSpec, TimelineNode } from '@/data/types';
import { de } from '@/i18n/de';
import s from './archive.module.css';

const t = de.archive.pages;

function Facts({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className={s.facts}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Nodes({ nodes }: { nodes: TimelineNode[] }) {
  return (
    <ol className={s.nodes}>
      {nodes.map((node) => (
        <li key={`${node.time}-${node.title}`} data-tone={node.tone}>
          <time>{node.time}</time>
          <strong>{node.title}</strong>
          <span>{node.text}</span>
          {node.actor && (
            <span className={s.actor}>
              {t.actor}: {node.actor}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

function List({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <>
      <h4>{title}</h4>
      {items.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </>
  );
}

function Body({ page }: { page: PageSpec }) {
  switch (page.type) {
    case 'cover': {
      const d = page.data;
      if (d.variant === 'memo') {
        return (
          <>
            {d.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            <List
              title={t.sideFiles}
              items={d.links.map((link) => `${link.caseId} ${link.title}`)}
              empty={t.noSideFiles}
            />
            <p className={s.signature}>
              {t.signature}, {d.officer}
            </p>
          </>
        );
      }
      return (
        <>
          <p className={s.agency}>{t.agency}</p>
          <Facts
            rows={[
              [t.fileNo, d.caseId],
              [t.subject, d.title],
              [t.statusLabel, t.status[d.status]],
              [t.opened, fmtDateTime(d.openedAt)],
              [t.officer, d.officer],
            ]}
          />
          <p className={s.stampText}>{t.confidential}</p>
        </>
      );
    }
    case 'dnaTrail': {
      const d = page.data;
      const rows: Array<[string, string]> = [
        [t.item, d.item],
        [t.enchantments, d.enchantments.length ? d.enchantments.join(', ') : t.noEnchantments],
      ];
      if (d.durability) rows.push([t.durability, `${d.durability.current}/${d.durability.max}`]);
      return (
        <>
          <Facts rows={rows} />
          <Nodes nodes={d.nodes} />
        </>
      );
    }
    case 'coords': {
      const d = page.data;
      return (
        <>
          <table className={s.table}>
            <thead>
              <tr>
                {d.columns.map((column) => (
                  <th key={column} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.rows.map((row) => (
                <tr key={row.join('|')}>
                  {row.map((cell, index) => (
                    <td key={index}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {d.note && <p>{d.note}</p>}
          {d.look && <Facts rows={[[t.look, `${t.yawPitch(d.look.yaw, d.look.pitch)} (${d.look.label})`]]} />}
          {d.heights.length > 0 && (
            <List title={t.heights} items={d.heights.map((level) => `${level.label} ${level.y}`)} empty="" />
          )}
        </>
      );
    }
    case 'scene': {
      const d = page.data;
      return (
        <>
          <Facts
            rows={[
              [t.world, d.world],
              [t.region, d.region],
              [t.chunk, d.chunk],
              [t.position, fmtCoordsAuto(d.position)],
              [t.daytime, d.daytime],
              [t.weather, d.weather],
              [t.nearby, d.nearby.length ? d.nearby.join(', ') : t.nobody],
            ]}
          />
          <List
            title={t.plan}
            items={[
              ...d.plan.boxes.map((box) => box.label),
              ...d.plan.marks.map((mark) => `${mark.label} (${mark.x}, ${mark.z})`),
            ]}
            empty=""
          />
        </>
      );
    }
    case 'radar': {
      const d = page.data;
      return (
        <>
          <p>{t.radarAt(fmtClock(d.at, true), fmtCoordsAuto(d.center))}</p>
          {d.rows.length === 0 ? (
            <p>{t.noWitness}</p>
          ) : (
            <table className={s.table}>
              <thead>
                <tr>
                  {t.radarColumns.map((column) => (
                    <th key={column} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.rows.map((row) => (
                  <tr key={row.name} data-muted={row.muted || undefined}>
                    <th scope="row">{row.name}</th>
                    <td>{t.blocks(fmtDecimal(row.distance, 1))}</td>
                    <td>{row.lineOfSight}</td>
                    <td>
                      {[row.status, ...row.tags.filter((tag) => !row.status.includes(tag))].join(' · ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {d.rows.some((row) => row.muted) && <p>{t.mutedNote}</p>}
        </>
      );
    }
    case 'protocol': {
      const d = page.data;
      return (
        <>
          {d.duration && <Facts rows={[[t.duration, d.duration]]} />}
          <Nodes nodes={d.nodes} />
          {d.sketch && (
            <List
              title={t.sketch}
              items={[t.sketchParts.wire, t.sketchParts.lamp, t.sketchParts.lever, t.sketchParts.door]}
              empty=""
            />
          )}
          {d.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </>
      );
    }
    case 'chat': {
      const d = page.data;
      return (
        <>
          <p>{t.chatRange(fmtClock(d.from), fmtClock(d.to))}</p>
          <ol className={s.chat}>
            {d.lines.map((line, index) => {
              const words = chatWords(line);
              return (
                <li key={index} data-kind={line.kind}>
                  <time>{fmtClock(line.at)}</time> <b>{words.tag}</b> {words.text}
                </li>
              );
            })}
          </ol>
        </>
      );
    }
    case 'person': {
      const d = page.data;
      return (
        <>
          <Facts
            rows={[
              [t.name, d.name],
              [t.role, d.role],
              [t.firstJoin, fmtDate(d.firstJoinAt)],
              [t.playtime, t.playtimeValue(Math.floor(d.playtimeMinutes / 60), d.playtimeMinutes % 60)],
              [t.sessions, String(d.sessionCount)],
              [t.uuid, d.uuid],
            ]}
          />
          <List title={t.warnings} items={d.warnings} empty={t.noWarnings} />
          <List title={t.notes} items={d.notes} empty={t.noNotes} />
          <List
            title={t.linked}
            items={d.links.map((link) => `${link.caseId} ${link.title}`)}
            empty={t.noLinked}
          />
        </>
      );
    }
  }
}

/** One page of a file as text. */
export function PageText({ file, index }: { file: ArchiveFile; index: number }) {
  const page = file.pages[index];
  if (!page) return null;
  return (
    <article className={s.pageText} data-page-text={index + 1}>
      <header>
        <span>{t.footer(file.id, index + 1, file.pages.length)}</span>
        <h3>{pageTitle(page)}</h3>
      </header>
      <Body page={page} />
    </article>
  );
}
