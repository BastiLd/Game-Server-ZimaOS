// Central text file for every visible string of the interface (PLAN 9.24).
// Each stage adds its own block; components never contain literal UI text.
import { OS_NAME, OS_VENDOR, OS_VERSION, SERVER_NAME } from '@/config/brand';

export const de = {
  common: {
    ok: 'OK',
    cancel: 'Abbrechen',
    close: 'Schließen',
    yes: 'Ja',
    no: 'Nein',
    apply: 'Übernehmen',
    notAvailableTitle: 'Vorschau',
    notAvailable: 'Diese Funktion ist in der Vorschau nicht verfügbar.',
    notAvailableDetail: (feature: string) => `Angefragt: ${feature}`,
    loading: 'Wird geladen …',
  },
  themes: {
    realistic: 'Realistisch',
    watercolor: 'Aquarell',
    pixel: 'Pixel',
    label: 'Darstellung',
  },
  start: {
    title: OS_NAME,
    subtitle: `${OS_VENDOR} · Dienststelle ${SERVER_NAME}`,
    version: `Version ${OS_VERSION}`,
    foundation: 'Fundament steht. Das System wird in den nächsten Etappen aufgebaut.',
    fonts: 'Schriftproben',
    fontUi: 'Oberfläche',
    fontDoc: 'Aktenschrift',
    fontMono: 'Konsole',
    fontNote: 'Handnotiz',
    sample: 'Aktenzeichen 2026-ITM-88492 · 07.12.2026 · 00:33:40',
  },
} as const;

export type Texts = typeof de;
