'use client';

import { REPLAY_WINDOW } from '@/config/brand';
import { useQuery, type ItemEventKind, type Witness } from '@/data';
import { fmtCoordsAuto, fmtDecimal } from '@/data/format';
import { fmtClock, fmtDate } from '@/data/time';
import { de } from '@/i18n/de';
import { showPanel } from '@/os/dialogs';
import { openCase, openReplay } from '@/os/entries';
import { Badge, Button, cx, Table } from '@/ui';
import { SkinHead } from '../shared/SkinHead';
import s from './dna.module.css';

const t = de.dna;

/** In voice range, hidden and sneaking: somebody who may have listened (PLAN 5). */
const isListener = (w: Witness): boolean =>
  w.inVoiceRange && w.sneaking && w.lineOfSight !== 'clear' && !w.muted;

function EventFile({ eventId, close }: { eventId: number; close: (result?: string) => void }) {
  const query = useQuery(`event:${eventId}`, (p) => p.getItemEvent(eventId));
  const file = query.data;
  if (query.state === 'loading')
    return (
      <p className={s.eventNote} role="status">
        {t.eventLoading}
      </p>
    );
  if (!file)
    return (
      <p className={s.eventNote}>{query.state === 'error' ? de.os.frame.errorMessage : t.eventMissing}</p>
    );

  const { event, actor, witnesses, next } = file;
  const replay = () => {
    close();
    void openReplay({
      caseId: file.caseId,
      from: event.at - REPLAY_WINDOW.beforeSeconds * 1000,
      to: event.at + REPLAY_WINDOW.afterSeconds * 1000,
      at: event.at,
    });
  };
  const openFile = () => {
    close();
    void openCase(file.caseId);
  };

  return (
    <div className={s.event} data-event-file={event.id}>
      <dl className={s.facts}>
        <dt>{t.evTime}</dt>
        <dd className={s.mono}>
          {fmtDate(event.at)} {fmtClock(event.at, true)}
        </dd>
        <dt>{file.actorIsSuspect ? t.evSuspect : t.evActor}</dt>
        <dd>
          {event.actorName ? (
            <span className={s.actor}>
              {actor ? <SkinHead skin={actor.skin} name={actor.name} size={20} /> : null}
              <strong>{event.actorName}</strong>
              {event.pingMs !== null && event.gamemode ? (
                <span>
                  ({de.data.pingLabel(event.pingMs)}, {event.gamemode})
                </span>
              ) : null}
            </span>
          ) : (
            t.noActor
          )}
        </dd>
        <dt>{t.evProcess}</dt>
        <dd>
          {event.details}
          {event.slots ? <span className={s.sub}>{event.slots}</span> : null}
          {event.entityId !== null ? <span className={s.sub}>{t.evEntity(event.entityId)}</span> : null}
        </dd>
        <dt>{t.evPosition}</dt>
        <dd>
          <span className={s.mono}>{fmtCoordsAuto(event.position)}</span>
          <span className={s.sub}>
            {event.place}, {de.data.world(event.world)}
          </span>
        </dd>
        {event.look ? (
          <>
            <dt>{t.evLook}</dt>
            <dd>{t.evLookValue(event.look.label, event.look.yaw, event.look.pitch)}</dd>
          </>
        ) : null}
        <dt>{t.evCase}</dt>
        <dd className={s.mono}>{file.caseId}</dd>
      </dl>

      <h3 className={s.h3}>{t.evWitnesses}</h3>
      {witnesses.length === 0 ? (
        <p className={s.dim}>{t.evNoWitnesses}</p>
      ) : (
        <Table
          className={s.witnessTable}
          head={[t.wColPlayer, t.wColDistance, t.wColSight, t.wColStatus]}
          rows={witnesses.map((w) => [
            <span key="n" className={cx(w.muted && s.muted)}>
              {w.playerName}
            </span>,
            <span key="d" className={cx(w.muted && s.muted)}>
              {de.data.blocks(fmtDecimal(w.distance))}
            </span>,
            <span key="s" className={cx(w.muted && s.muted)}>
              {w.lineOfSightLabel}
            </span>,
            <span key="t" className={cx(s.witnessStatus, w.muted && s.muted)}>
              {w.status}
              {isListener(w) ? (
                <span className={s.listenerBadge}>
                  <Badge brackets>{t.listener}</Badge>
                </span>
              ) : null}
              {w.muted ? <span className={s.sub}>{t.mutedNote}</span> : null}
            </span>,
          ])}
        />
      )}

      <h3 className={s.h3}>{next ? t.evNext(fmtDecimal(next.deltaMs / 1000)) : t.evNoNext}</h3>
      {next ? (
        <p className={s.next}>
          <span>
            <span className={s.mono}>{fmtClock(next.event.at, true)}</span> {next.event.details}
            {next.event.actorName ? `, ${next.event.actorName}` : ''}
          </span>
          <Button
            size="small"
            onClick={() => close(`event:${next.event.id}:${next.event.kind}`)}
            data-event-next="true"
          >
            {t.evShowNext}
          </Button>
        </p>
      ) : null}

      <div className={s.eventButtons}>
        <Button onClick={openFile} data-event-case="true">
          {de.data.openCase}
        </Button>
        <Button onClick={replay} data-event-replay="true">
          {de.data.createReplay}
        </Button>
        <Button isDefault onClick={() => close()}>
          {de.common.close}
        </Button>
      </div>
    </div>
  );
}

/** Opens the event file of a station; "Anzeigen" at the following event continues with that one. */
export async function openEventFile(eventId: number, kind: ItemEventKind): Promise<void> {
  let current: { id: number; kind: ItemEventKind } | null = { id: eventId, kind };
  while (current) {
    const { id } = current;
    const result: string | null = await showPanel({
      title: t.eventTitle(id, t.eventKinds[current.kind]),
      icon: 'dna',
      width: 640,
      testId: 'event',
      render: (close) => <EventFile eventId={id} close={close} />,
    });
    const match: RegExpExecArray | null = result ? /^event:(\d+):(\w+)$/.exec(result) : null;
    current = match ? { id: Number(match[1]), kind: match[2] as ItemEventKind } : null;
  }
}
