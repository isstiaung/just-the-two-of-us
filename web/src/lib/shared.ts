// Values the browser code and the server code both need. Nothing in here may
// import the database: a 'use client' component that imports from a module
// pulls that whole module, and the database only exists on the server.

// Photos on one moment.
export const MAX_PHOTOS = 6;

// The small set either person can pick from. Kept short on purpose — it is a
// nudge, not a keyboard.
export const REACTION_EMOJIS = ['❤️', '😂', '😢', '😮'] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

export function isReactionEmoji(value: unknown): value is ReactionEmoji {
  return typeof value === 'string' && (REACTION_EMOJIS as readonly string[]).includes(value);
}

// Reactions keyed by person: { publisher?: '❤️', consumer?: '😂' }.
export type ReactionMap = Partial<Record<'publisher' | 'consumer', string>>;

// The two sections kept in the entries table. A database that has been in use
// for a while may hold rows from sections that have since been retired (and
// whose things now live elsewhere under the same ids), so anything that looks
// an entry up by id asks for one of these channels too.
export const ENTRY_CHANNELS: ('noticing' | 'jukebox')[] = ['noticing', 'jukebox'];
