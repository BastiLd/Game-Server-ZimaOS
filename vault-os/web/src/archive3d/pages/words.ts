// Wording shared by the drawn page (canvas) and the reading mode (HTML), so both say the same.
import type { ArchiveChatLine, PageSpec } from '@/data/types';
import { de } from '@/i18n/de';

const chat = de.chat;
const pages = de.archive.pages;

/** Tag and text of one line of a chat protocol. */
export function chatWords(line: ArchiveChatLine): { tag: string; text: string } {
  if (line.kind === 'voice') {
    const seconds = Math.round((line.voice?.durationMs ?? 0) / 1000);
    const listeners = line.voice?.listeners.length ? line.voice.listeners.join(', ') : chat.voiceNobody;
    return {
      tag: `${chat.voiceTag} ${pages.voiceMeta}`,
      text: chat.voice(line.name ?? '', seconds, listeners),
    };
  }
  if (line.kind === 'system') {
    const e = line.system;
    const text = !e
      ? line.text
      : e.kind === 'join'
        ? chat.sysJoin(e.name)
        : e.kind === 'leave'
          ? chat.sysLeave(e.name, e.reason)
          : chat.sysLockdown(e.name, e.by);
    return { tag: chat.serverTag, text };
  }
  const name = chat.chatLine(line.name ?? '');
  return { tag: line.kind === 'staff' ? `${pages.staffTag} ${name}` : name, text: line.text };
}

/** Name of a page for the table of contents and the breadcrumbs. */
export function pageTitle(page: PageSpec): string {
  switch (page.type) {
    case 'cover':
      return page.data.variant === 'memo' ? pages.typeNames.memo : pages.typeNames.cover;
    case 'person':
      return pages.typeNames.person;
    case 'dnaTrail':
      return pages.typeNames.dnaTrail;
    default:
      return page.data.heading || pages.typeNames[page.type];
  }
}
