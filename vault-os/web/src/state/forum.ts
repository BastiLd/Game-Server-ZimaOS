// What the user writes in the forum of the preview (PLAN 9.19): posts and topics that
// exist only locally and are gone after the page is reloaded.
import { create } from 'zustand';
import { PLAYERS } from '@/config/brand';
import type { ForumPost, ForumTopic } from '@/data/types';
import { liveNow } from '@/os/clock';

/** (Opus 5.6) What a moderator changed about a topic. */
export interface TopicChange {
  pinned?: boolean;
  closed?: boolean;
  sectionId?: string;
  removed?: boolean;
}

interface ForumState {
  posts: Record<string, ForumPost[]>;
  topics: ForumTopic[];
  changes: Readonly<Record<string, TopicChange>>;
  moderate: (topicId: string, change: TopicChange) => void;
  addPost: (topicId: string, text: string) => void;
  /** Creates a topic and returns its id. */
  addTopic: (sectionId: string, title: string, text: string) => string;
}

let counter = 0;

export const useForumStore = create<ForumState>((set) => ({
  posts: {},
  topics: [],
  changes: {},
  moderate: (topicId, change) =>
    set((state) => ({
      changes: { ...state.changes, [topicId]: { ...state.changes[topicId], ...change } },
    })),
  addPost: (topicId, text) => {
    counter += 1;
    const post: ForumPost = { id: `local-${counter}`, author: PLAYERS.admin, at: liveNow(), text };
    set((state) => ({ posts: { ...state.posts, [topicId]: [...(state.posts[topicId] ?? []), post] } }));
  },
  addTopic: (sectionId, title, text) => {
    counter += 1;
    const id = `neu-${counter}`;
    const at = liveNow();
    const topic: ForumTopic = {
      id,
      sectionId,
      title,
      author: PLAYERS.admin,
      createdAt: at,
      fresh: true,
      views: 1,
      posts: [{ id: `local-${counter}-0`, author: PLAYERS.admin, at, text }],
    };
    set((state) => ({ topics: [...state.topics, topic] }));
    return id;
  },
}));

/** The topics with the changes of the moderation; deleted ones are gone. */
export const moderated = (topics: ForumTopic[], changes: ForumState['changes']): ForumTopic[] =>
  topics
    .filter((topic) => !changes[topic.id]?.removed)
    .map((topic) => (changes[topic.id] ? { ...topic, ...changes[topic.id] } : topic));
