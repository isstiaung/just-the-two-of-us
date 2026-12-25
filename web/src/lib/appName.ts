// What the app calls itself: on the sign-in page, in the header, in the
// browser tab and on a phone's home screen.
//
// Set NEXT_PUBLIC_APP_NAME in web/.env to give your copy a name of your own.
// NEXT_PUBLIC_APP_SHORT_NAME is the label under the home-screen icon, where
// only about twelve characters fit; unset, a name of your own is used as it is.
//
// Like the display names in people.ts these are read at BUILD time, and each
// must be written out in full for the build to inline it.
export const DEFAULT_APP_NAME = 'Just the Two of Us';
export const DEFAULT_APP_SHORT_NAME = 'Two of Us';

const own = process.env.NEXT_PUBLIC_APP_NAME?.trim();

export const APP_NAME = own || DEFAULT_APP_NAME;
export const APP_SHORT_NAME = process.env.NEXT_PUBLIC_APP_SHORT_NAME?.trim() || own || DEFAULT_APP_SHORT_NAME;
