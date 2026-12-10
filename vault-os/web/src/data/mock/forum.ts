// Mock data of the forum (PLAN 9.19): sections, the story topic of the case and seeded
// everyday topics. All texts are own, short and family-friendly.
import { CASE_IDS, PLAYERS } from '@/config/brand';
import { CASE_DAY_START, DAY_MS } from '../time';
import type { ForumData, ForumMember, ForumPost, ForumSection, ForumTopic } from '../types';
import { PLAYER_LIST } from './players';
import { createRng } from './rng';

/** A time `days` before the day of the case. */
const when = (days: number, time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return CASE_DAY_START - days * DAY_MS + ((h ?? 0) * 60 + (m ?? 0)) * 60000;
};

export const FORUM_SECTIONS: readonly ForumSection[] = [
  {
    id: 'ankuendigungen',
    name: 'Ankündigungen',
    description: 'Neuigkeiten vom Team. Hier schreibt nur das Team.',
    access: 'staff-writes',
  },
  {
    id: 'allgemeines',
    name: 'Allgemeines',
    description: 'Alles rund um den Server und die Gemeinschaft.',
    access: 'open',
  },
  {
    id: 'bauprojekte',
    name: 'Bauprojekte',
    description: 'Zeigt eure Bauwerke und sucht Mitbauer.',
    access: 'open',
  },
  { id: 'handel', name: 'Handel und Märkte', description: 'Tauschen, kaufen und verkaufen.', access: 'open' },
  {
    id: 'meldungen',
    name: 'Meldungen und Beschwerden',
    description: 'Sichtbar für den Autor und das Team.',
    access: 'author-and-staff',
  },
  {
    id: 'einsprueche',
    name: 'Ban-Einsprüche',
    description: 'Einspruch gegen eine Sperre. Sichtbar für den Autor und das Team.',
    access: 'author-and-staff',
  },
  { id: 'staff', name: 'Staff-Bereich', description: 'Nur für Administratoren.', access: 'staff-only' },
];

let postCounter = 0;
const post = (author: string, at: number, text: string, pictures?: number[]): ForumPost => {
  postCounter += 1;
  return { id: `p${postCounter}`, author, at, text, pictures };
};

const A = PLAYERS.admin;

const STORY: ForumTopic = {
  id: 'eisenschaufel-verschwunden',
  sectionId: 'meldungen',
  title: 'Eisenschaufel aus meiner Truhe verschwunden',
  author: PLAYERS.owner,
  createdAt: when(0, '01:12'),
  status: 'In Bearbeitung',
  fresh: true,
  views: 9,
  linkedCase: CASE_IDS.item,
  posts: [
    post(
      PLAYERS.owner,
      when(0, '01:12'),
      'Hallo zusammen,\n\nmeine **Eisenschaufel mit Effizienz II** ist verschwunden. Sie lag in meiner eigenen Truhe in der Lagerhütte, in Slot 12. Um 00:28 habe ich sie hineingelegt, kurz nach halb eins war sie nicht mehr da.\n\nIch habe sie niemandem geliehen. Kann das Team bitte nachsehen, wer an der Truhe war?',
    ),
    post(A, when(0, '01:20'), 'Danke für die Meldung. Die Akte ist angelegt, wir melden uns.'),
    post(PLAYERS.owner, when(0, '01:31'), 'Vielen Dank für die schnelle Antwort! Ich warte ab.'),
  ],
};

const FIXED: ForumTopic[] = [
  {
    id: 'serverregeln',
    sectionId: 'ankuendigungen',
    title: 'Serverregeln (Stand 01.12.2026)',
    author: A,
    createdAt: when(6, '10:00'),
    pinned: true,
    closed: true,
    views: 412,
    posts: [
      post(
        A,
        when(6, '10:00'),
        'Willkommen auf EICHENHAIN. Damit alle Spaß haben, gelten diese Regeln:\n\n- Seid freundlich zueinander.\n- Fremde Truhen und Bauwerke bleiben, wie sie sind.\n- Kein Betrug beim Handel.\n- Fallen, die andere schädigen, sind verboten.\n- Bei Streit hilft das Team: Schreibt in **Meldungen und Beschwerden**.\n\nDas Team protokolliert Zugriffe auf Container und Blöcke, um Diebstahl aufklären zu können. Tonaufnahmen gibt es nicht.',
      ),
    ],
  },
  {
    id: 'wartung-dienstag',
    sectionId: 'ankuendigungen',
    title: 'Wartung am Dienstag um 04:00',
    author: A,
    createdAt: when(1, '18:30'),
    fresh: true,
    views: 77,
    posts: [
      post(
        A,
        when(1, '18:30'),
        'Am Dienstag startet der Server um 04:00 neu. Die Wartung dauert etwa zehn Minuten. Im Chat erscheint fünf Minuten und eine Minute vorher eine Warnung.',
      ),
      post('Tannenzapfen', when(1, '19:02'), 'Danke für die Vorwarnung. Ich räume vorher meine Öfen leer.'),
    ],
  },
  {
    id: 'vorstellungsrunde',
    sectionId: 'allgemeines',
    title: 'Vorstellungsrunde',
    author: 'Tannenzapfen',
    createdAt: when(40, '16:20'),
    pinned: true,
    views: 630,
    posts: [
      post(
        'Tannenzapfen',
        when(40, '16:20'),
        'Neu hier? Stellt euch kurz vor: Was baut ihr gern, und wann seid ihr meistens online?',
      ),
      post(
        'KupferKarl',
        when(39, '17:05'),
        'Ich bin Karl und baue am liebsten am Wasser. Abends bin ich fast immer da.',
      ),
      post(
        'LavaLisa',
        when(31, '15:40'),
        'Lisa hier. Ich sammle Lava für meine Glasöfen, daher der Name. *Bitte nicht nachmachen ohne Eimer.*',
      ),
      post('Nebelwolf', when(12, '20:11'), 'Hallo! Ich erkunde gern Höhlen und zeichne Karten davon.'),
      post(
        'Brotkrume',
        when(3, '14:48'),
        'Ich bin neu und habe eine kleine Bäckerei am Spawn eröffnet. Kommt vorbei!',
      ),
    ],
  },
  {
    id: 'marktplatz-mitbauen',
    sectionId: 'allgemeines',
    title: 'Wer baut am Marktplatz mit?',
    author: 'BlockBäcker',
    createdAt: when(2, '17:12'),
    fresh: true,
    views: 58,
    posts: [
      post(
        'BlockBäcker',
        when(2, '17:12'),
        'Der Marktplatz am Spawn braucht noch Stände und ein Dach. Wer hat Lust, am Wochenende mitzubauen?',
      ),
      post(
        'PixelPilz',
        when(2, '17:40'),
        'Ich bringe Holz und Wolle mit. Welche Farben sollen die Dächer haben?',
      ),
      post(
        'BlockBäcker',
        when(2, '18:03'),
        '> Welche Farben sollen die Dächer haben?\n\nRot und Weiß im Wechsel, wie bei einem richtigen Markt.',
      ),
    ],
  },
  {
    id: 'mein-hafen',
    sectionId: 'bauprojekte',
    title: 'Mein Hafen',
    author: 'KupferKarl',
    createdAt: when(5, '19:30'),
    views: 143,
    posts: [
      post(
        'KupferKarl',
        when(5, '19:30'),
        'Mein Hafen am Fluss ist fast fertig. Es gibt einen Steg, zwei Boote und ein Lagerhaus. Hier ein paar Bilder vom Stand der Dinge:',
        [11, 27, 43],
      ),
      post(
        'LavaLisa',
        when(5, '20:02'),
        'Sehr schön! Der Steg gefällt mir. Brauchst du noch Laternen? Ich habe welche übrig.',
      ),
      post('KupferKarl', when(4, '18:15'), 'Gern, Laternen fehlen mir noch. Ich hole sie morgen ab.'),
    ],
  },
  {
    id: 'leuchtturm-am-fluss',
    sectionId: 'bauprojekte',
    title: 'Leuchtturm am Fluss',
    author: 'LavaLisa',
    createdAt: when(9, '15:10'),
    views: 96,
    posts: [
      post(
        'LavaLisa',
        when(9, '15:10'),
        'Ich baue einen Leuchtturm an der Flussbiegung. Er wird 30 Blöcke hoch. Hat jemand Tipps für das Licht oben?',
        [58],
      ),
      post(
        'FelsFritz',
        when(9, '16:33'),
        'Nimm Redstone-Lampen mit einem Tageslichtsensor, dann leuchtet er nur nachts.',
      ),
    ],
  },
  {
    id: 'baumhaus-dorf',
    sectionId: 'bauprojekte',
    title: 'Baumhaus-Dorf im Wald',
    author: 'Tannenzapfen',
    createdAt: when(15, '13:25'),
    views: 120,
    posts: [
      post(
        'Tannenzapfen',
        when(15, '13:25'),
        'Im Wald nördlich vom Spawn entsteht ein Dorf aus Baumhäusern. Wer ein eigenes Haus möchte, meldet sich hier.',
        [72, 84],
      ),
      post('Brotkrume', when(3, '15:20'), 'Ich hätte gern ein kleines Haus mit Backofen!'),
    ],
  },
  {
    id: 'diamanten-gegen-eisen',
    sectionId: 'handel',
    title: 'Suche Diamanten, biete Eisenbarren',
    author: 'BlockBäcker',
    createdAt: when(1, '16:45'),
    fresh: true,
    views: 41,
    posts: [
      post(
        'BlockBäcker',
        when(1, '16:45'),
        'Ich suche 4 Diamanten und biete dafür 48 Eisenbarren. Übergabe am Marktplatz.',
      ),
      post('KupferKarl', when(1, '17:30'), 'Zwei Diamanten könnte ich abgeben. Passt morgen Abend?'),
    ],
  },
  {
    id: 'buecher-gegen-karotten',
    sectionId: 'handel',
    title: 'Tausche Bücher gegen Karotten',
    author: 'Brotkrume',
    createdAt: when(7, '12:05'),
    views: 35,
    posts: [
      post(
        'Brotkrume',
        when(7, '12:05'),
        'Für meine Kaninchen brauche ich Karotten. Ich gebe ein Buch für acht Karotten.',
      ),
    ],
  },
  STORY,
  {
    id: 'weizenfeld-zertrampelt',
    sectionId: 'meldungen',
    title: 'Mein Weizenfeld wurde zertrampelt',
    author: 'Brotkrume',
    createdAt: when(8, '11:20'),
    closed: true,
    status: 'Erledigt',
    views: 14,
    posts: [
      post(
        'Brotkrume',
        when(8, '11:20'),
        'Heute früh war mein Weizenfeld hinter der Bäckerei zertrampelt. Kann jemand nachsehen, was passiert ist?',
      ),
      post(
        A,
        when(8, '12:02'),
        'Wir haben nachgesehen: Es waren Schafe, kein Spieler. Ein Zaun um das Feld hilft. Das Thema ist damit erledigt.',
      ),
    ],
  },
  {
    id: 'einspruch-bann',
    sectionId: 'einsprueche',
    title: 'Einspruch gegen meinen Bann',
    author: 'Moosmann77',
    createdAt: when(4, '09:14'),
    status: 'In Prüfung',
    views: 6,
    posts: [
      post(
        'Moosmann77',
        when(4, '09:14'),
        'Ich wurde gesperrt, weil ich mehrfach fremde Truhen geöffnet habe. Das tut mir leid. Ich bitte um eine zweite Chance.',
      ),
      post(
        A,
        when(4, '10:40'),
        'Danke für die ehrlichen Worte. Wir besprechen den Einspruch im Team und antworten hier.',
      ),
    ],
  },
  {
    id: 'dienstplan',
    sectionId: 'staff',
    title: 'Dienstplan',
    author: A,
    createdAt: when(10, '09:00'),
    pinned: true,
    views: 52,
    posts: [
      post(
        A,
        when(10, '09:00'),
        'Wer ist wann erreichbar?\n\n- Montag bis Mittwoch: Tannenzapfen\n- Donnerstag und Freitag: Nebelwolf\n- Wochenende: ADMIN_01\n\nTauschwünsche bitte hier eintragen.',
      ),
      post('Nebelwolf', when(9, '21:15'), 'Ich übernehme zusätzlich den Dienstagabend.'),
    ],
  },
  {
    id: 'lockdown-protokoll',
    sectionId: 'staff',
    title: `Lockdown-Protokoll ${CASE_IDS.lockdown}`,
    author: A,
    createdAt: when(0, '01:08'),
    fresh: true,
    views: 4,
    linkedCase: CASE_IDS.lockdown,
    posts: [
      post(
        A,
        when(0, '01:08'),
        `Kurzprotokoll zum Lockdown gegen ${PLAYERS.suspect}:\n\n- 00:36:10 Lockdown ausgelöst\n- 00:36:40 in den Verhörraum versetzt\n- 00:41:55 Verlassen während des Lockdowns, NPC-Klon gesetzt\n- 00:44:03 Wiedereintritt\n- 01:02:48 Lockdown aufgehoben\n\nDie Einzelheiten stehen in der Akte.`,
      ),
    ],
  },
];

const FILLER_TITLES = [
  'Welche Farm lohnt sich am Anfang?',
  'Suche Mitspieler für eine Minenbahn',
  'Lieblingsblock? Meiner ist Kupfer',
  'Sonnenaufgang am Fluss',
  'Tipps gegen Creeper vor der Haustür',
  'Wann ist das nächste Bau-Event?',
  'Danke an alle Helfer vom Wochenende',
  'Brücke über den Fluss: Holz oder Stein?',
  'Gemeinsames Lager am Spawn',
  'Wer hat die Schafe bunt gefärbt?',
];
const FILLER_OPENERS = [
  'Was meint ihr dazu? Ich freue mich über jede Antwort.',
  'Ich bin gespannt auf eure Ideen und Erfahrungen.',
  'Vielleicht hat jemand von euch einen guten Tipp.',
  'Schreibt gern, wenn ihr mitmachen wollt.',
];
const FILLER_REPLIES = [
  'Gute Idee, ich bin dabei.',
  'Das habe ich mich auch schon gefragt.',
  'Ich kann am Samstag helfen.',
  'Bei mir hat das gut geklappt.',
  'Ich bringe Material mit.',
  'Danke für den Hinweis!',
];
const FILLER_AUTHORS = [
  'FelsFritz',
  'Tannenzapfen',
  'BlockBäcker',
  'KupferKarl',
  'PixelPilz',
  'LavaLisa',
  'Brotkrume',
  'Nebelwolf',
];

function fillerTopics(): ForumTopic[] {
  const rng = createRng(1919);
  return FILLER_TITLES.map((title, i) => {
    const author = rng.pick(FILLER_AUTHORS);
    const days = 3 + i * 3 + rng.int(0, 2);
    const start = when(days, `${rng.int(10, 21)}:${String(rng.int(0, 59)).padStart(2, '0')}`);
    const posts = [post(author, start, `${title.replace(/\?$/, '')}: ${rng.pick(FILLER_OPENERS)}`)];
    const replies = rng.int(1, 4);
    for (let r = 0; r < replies; r += 1) {
      const others = FILLER_AUTHORS.filter((name) => name !== posts[posts.length - 1]?.author);
      posts.push(
        post(rng.pick(others), start + (r + 1) * rng.int(20, 300) * 60000, rng.pick(FILLER_REPLIES)),
      );
    }
    return {
      id: `thema-${i + 1}`,
      sectionId: 'allgemeines',
      title,
      author,
      createdAt: start,
      views: rng.int(18, 240),
      posts,
    };
  });
}

export const FORUM_TOPICS: readonly ForumTopic[] = [...FIXED, ...fillerTopics()];

const RANKS: Record<string, string> = {
  [PLAYERS.admin]: 'Administrator',
  Nebelwolf: 'Ermittler',
  Tannenzapfen: 'Moderator',
};
const SIGNATURES = [
  'Erst graben, dann fragen.',
  'Ein Block nach dem anderen.',
  'Bitte Türen schließen, wegen der Zombies.',
  'Kupfer wird mit der Zeit immer schöner.',
  'Frisches Brot gibt es am Spawn.',
  'Wer suchet, der findet. Meistens Kies.',
  'Lava ist kein Spielzeug.',
];

function members(): ForumMember[] {
  const rng = createRng(1920);
  return PLAYER_LIST.map((player, i) => {
    const written = FORUM_TOPICS.reduce(
      (sum, topic) => sum + topic.posts.filter((entry) => entry.author === player.name).length,
      0,
    );
    return {
      uuid: player.uuid,
      name: player.name,
      skin: player.skin,
      rank: player.banned ? 'Gesperrt' : (RANKS[player.name] ?? 'Mitglied'),
      staff: player.name in RANKS,
      banned: player.banned === true,
      // Posts in topics that are not part of the preview count as well.
      posts: written + rng.int(3, 180),
      memberSince: player.firstSeenAt,
      signature:
        player.name === PLAYERS.admin
          ? 'Fragen zum Server? Schreibt dem Team.'
          : (SIGNATURES[i % SIGNATURES.length] ?? ''),
    };
  });
}

export const FORUM_DATA: ForumData = {
  sections: [...FORUM_SECTIONS],
  topics: [...FORUM_TOPICS],
  members: members(),
};
