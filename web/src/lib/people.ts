// Display names for the two people, keyed by their login identity (role).
// 'publisher' and 'consumer' are just the two logins; the names shown in the
// app come from the environment, so nobody's name lives in the code.
//
// NEXT_PUBLIC_* values are read at BUILD time and baked into the pages (the
// cards that show them run in the browser), so set them before `npm run build`
// and rebuild after changing them. Each must be written out in full below —
// Next only inlines `process.env.NEXT_PUBLIC_X` when it appears literally.
export const DEFAULT_PEOPLE = { publisher: 'Person One', consumer: 'Person Two' } as const;

const named = (value: string | undefined, fallback: string) => value?.trim() || fallback;

export const PEOPLE: Record<'publisher' | 'consumer', string> = {
  publisher: named(process.env.NEXT_PUBLIC_PUBLISHER_NAME, DEFAULT_PEOPLE.publisher),
  consumer: named(process.env.NEXT_PUBLIC_CONSUMER_NAME, DEFAULT_PEOPLE.consumer),
};
