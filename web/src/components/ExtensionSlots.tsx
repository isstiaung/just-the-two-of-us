'use client';

// The places in the app where extensions may show something. With no
// extensions built in, each of these renders nothing.
import { clientExtensions } from '@/lib/extensions/client';
import type { Role } from '@/lib/auth';
import type { ItemView, ListView } from '@/lib/lists';

export function ListPanels(props: { list: ListView; items: ItemView[]; myRole: Role }) {
  return (
    <>
      {clientExtensions.map((x) => (x.ListPanel ? <x.ListPanel key={x.id} {...props} /> : null))}
    </>
  );
}

export function ItemExtras(props: { list: ListView; item: ItemView; myRole: Role }) {
  return (
    <>
      {clientExtensions.map((x) => (x.ItemExtra ? <x.ItemExtra key={x.id} {...props} /> : null))}
    </>
  );
}

export function HomeCards(props: { myRole: Role }) {
  return (
    <>
      {clientExtensions.map((x) => (x.HomeCard ? <x.HomeCard key={x.id} {...props} /> : null))}
    </>
  );
}
