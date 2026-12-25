// The extensions that were in web/extensions/ when the app was built, server
// side. Never import this from a 'use client' component.
import type { ServerExtension } from './types';

const found = import.meta.glob<{ default?: ServerExtension }>('../../../extensions/*/server.ts', {
  eager: true,
});

export const serverExtensions = new Map<string, ServerExtension>(
  Object.entries(found)
    .filter(([, module]) => module.default)
    .map(([file, module]) => [file.split('/').at(-2) ?? '', module.default!])
);
