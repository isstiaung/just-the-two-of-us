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

// The biggest file the app stores. Photos are compressed in the browser and
// voice notes are a few minutes at most.
export const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;

// What a stored file is, by the ending of its name.
export const MIME_BY_EXT: Record<string, string> = {
  webm: 'audio/webm', m4a: 'audio/mp4', mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg',
  wav: 'audio/wav', aac: 'audio/aac', amr: 'audio/amr', caf: 'audio/x-caf',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', heif: 'image/heif',
  webp: 'image/webp', gif: 'image/gif',
};

// The type to serve a stored key as, from its ending; null when it is not a
// photo or audio ending.
export function mediaTypeFor(key: string): string | null {
  return MIME_BY_EXT[key.split('.').pop()?.toLowerCase() ?? ''] ?? null;
}

// What a downloaded copy says it is (data.json: format, version). The Import
// page reads only copies that say this, at this version or an older one.
export const EXPORT_FORMAT = 'two-of-us-export';
export const EXPORT_VERSION = 1;
