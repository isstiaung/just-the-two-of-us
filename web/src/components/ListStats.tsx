'use client';

import { PEOPLE } from '@/lib/people';
import { labelStyle, type ItemView, type ListView } from '@/lib/lists';
import type { Role } from '@/lib/auth';

function summarise(items: ItemView[], role: Role) {
  const theirs = items.filter((i) => i.createdBy === role);
  // Only items this viewer can already see the stars on carry an average — on
  // a blind list the rest are still hidden, and folding them in here would
  // leak them in aggregate.
  const rated = theirs.filter((i) => i.revealed && i.avg != null);
  const avg = rated.length > 0 ? rated.reduce((sum, i) => sum + (i.avg as number), 0) / rated.length : null;
  return { theirs, rated: rated.length, avg };
}

// One card per person: how many things they added, split by label, and how
// those are rated so far.
export default function ListStats({
  list,
  items,
  myRole,
}: {
  list: ListView;
  items: ItemView[];
  myRole: Role;
}) {
  const otherRole: Role = myRole === 'publisher' ? 'consumer' : 'publisher';

  return (
    <div className="grid grid-cols-2 gap-3">
      {([myRole, otherRole] as Role[]).map((role) => {
        const s = summarise(items, role);
        return (
          <div key={role} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
            <p className="text-xs font-medium text-gray-500">
              {PEOPLE[role]}
              {role === myRole && <span className="text-gray-300"> (you)</span>}
            </p>

            <p className="font-serif text-3xl text-gray-800 mt-1 leading-none">{s.theirs.length}</p>
            <p className="text-xs text-gray-400 mt-1">added</p>

            {list.labels.length > 0 && (
              <p className="text-xs mt-2">
                {list.labels.map((label, at) => (
                  <span key={label}>
                    {at > 0 && <span className="text-gray-300"> · </span>}
                    <span className={labelStyle(list.labels, label).text}>
                      {s.theirs.filter((i) => i.label === label).length} {label}
                    </span>
                  </span>
                ))}
              </p>
            )}

            {list.stars && (
              <p className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-400">
                {s.avg != null ? (
                  <>
                    <span className="text-warm-600 font-medium">{s.avg.toFixed(1)}</span> ★ average
                    <span className="block text-gray-300 mt-0.5">across {s.rated} rated so far</span>
                  </>
                ) : (
                  'rate a few to see an average'
                )}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
