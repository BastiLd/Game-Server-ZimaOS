// What the user writes in the forum of the preview (PLAN 9.19): posts and topics that
// exist only locally and are gone after the page is reloaded.
import { create } from 'zustand';
import { PLAYERS } from '@/config/brand';
import type { ForumPost, ForumTopic } from '@/data/types';
import { liveNow } from '@/os/clock';

interface ForumState {
  posts: Record<string, ForumPost[]>;
  topics: ForumTopic[];
  addPost: (topicId: string, text: string) => void;
  /** Creates a topic and returns its id. */
  addTopic: (sectionId: string, title: string, text: string) => string;
}

let counter = 0;

export const useForumStore = create<ForumState>((set) => ({
  posts: {},
  topics: [],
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
