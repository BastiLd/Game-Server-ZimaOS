// (Opus 5.5) Outbound links of the public preview (stage 10). The constants in config/brand.ts
// are empty by default; every entry stays invisible until its value is set.
import { CONTACT_EMAIL, DISCORD_URL, FEEDBACK_URL } from '@/config/brand';

export interface PreviewLinks {
  /** "Feedback geben" in the start menu and HILFE.hlp. */
  feedback: string | null;
  /** "Community" in HILFE.hlp and the about dialog. */
  community: string | null;
  /** mailto: link in the about dialog and the login window. */
  contact: string | null;
}

/** Pure: which links are shown for the given values. Empty or blank means hidden. */
export function previewLinks(values: { feedback: string; discord: string; email: string }): PreviewLinks {
  const set = (value: string): string | null => (value.trim() === '' ? null : value.trim());
  const email = set(values.email);
  return {
    feedback: set(values.feedback),
    community: set(values.discord),
    contact: email ? `mailto:${email}` : null,
  };
}

/** The links of this build. */
export const PREVIEW_LINKS = previewLinks({
  feedback: FEEDBACK_URL,
  discord: DISCORD_URL,
  email: CONTACT_EMAIL,
});

/** Opens an outbound link in a new tab without handing over the opener or the referrer. */
export function openExternal(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}
