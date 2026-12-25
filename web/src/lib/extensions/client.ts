// The extensions that were in web/extensions/ when the app was built, browser
// side. Safe to import from any component.
import type { ClientExtension } from './types';

const found = import.meta.glob<{ default?: ClientExtension }>('../../../extensions/*/client.tsx', {
  eager: true,
});

// The folder name is the id: "../../../extensions/<id>/client.tsx".
const idOf = (file: string) => file.split('/').at(-2) ?? '';

export const clientExtensions: (ClientExtension & { id: string })[] = Object.entries(found)
  .filter(([, module]) => module.default)
  .map(([file, module]) => ({ ...module.default!, id: idOf(file) }))
  .sort((a, b) => a.id.localeCompare(b.id));

// The sections extensions add to the menu.
export const sections = clientExtensions
  .filter((x) => x.section)
  .map((x) => ({ id: x.id, label: x.section!.label }));
