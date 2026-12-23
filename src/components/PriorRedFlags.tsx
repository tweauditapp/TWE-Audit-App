import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CHECKLIST_SECTIONS, ITEM_BY_NUMBER } from '../data/checklist';
import type { ItemResponse } from '../types';

export function PriorRedFlags({
  auditId,
  priorFlags,
}: {
  auditId: string;
  priorFlags: Map<number, ItemResponse>;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [expandedItem, setExpandedItem] = useState<number | null>(null);

  const items = useMemo(() => [...priorFlags.keys()].sort((a, b) => a - b), [priorFlags]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CHECKLIST_SECTIONS.map((section) => ({
      section,
      itemNumbers: section.itemNumbers.filter((itemNumber) => {
        if (!priorFlags.has(itemNumber)) return false;
        if (!q) return true;
        const prior = priorFlags.get(itemNumber)!;
        const item = ITEM_BY_NUMBER[itemNumber];
        const haystack = [
          String(itemNumber),
          'item ' + itemNumber,
          item?.title ?? '',
          'section ' + section.id,
          section.name,
          prior.riskControl,
          prior.penalty,
          prior.details,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      }),
    })).filter((group) => group.itemNumbers.length > 0);
  }, [priorFlags, query]);

  if (!items.length) return null;

  const count = items.length;
  const panelId = 'prior-red-flags-panel';

  return (
    <section className="mt-4 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-maroon/40">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-maroon/5"
      >
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-maroon text-xs font-bold text-white">
          {count}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-maroon">Red Flags (Prior Audit)</span>
          <span className="block truncate text-xs text-muted">
            {count} item{count === 1 ? '' : 's'} to recheck on this visit
          </span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-maroon/30 px-2.5 py-1 text-xs font-semibold text-maroon">
          {open ? 'Hide' : 'Show'}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={'h-4 w-4 transition-transform ' + (open ? 'rotate-180' : '')}
            aria-hidden="true"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>

      {open ? (
        <div id={panelId} className="border-t border-maroon/20 px-3 pb-3 pt-3">
          <p className="px-1 text-xs text-muted">
            Substandard on the previous audit for this centre. Tap an item to see last year&apos;s note, or use Open to
            jump straight to it.
          </p>
          {count > 4 ? (
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search item, section or note"
              aria-label="Search red flag items"
              className="mt-2 min-h-10 w-full rounded-lg border border-line px-3 text-sm"
            />
          ) : null}

          {groups.length === 0 ? (
            <p className="mt-3 px-1 text-sm text-muted">No red flag items match your search.</p>
          ) : null}

          <div className="mt-2 grid gap-3">
            {groups.map(({ section, itemNumbers }) => (
              <div key={section.id}>
                <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-teal">
                  Section {section.id} · {section.name}
                </p>
                <ul className="mt-1 divide-y divide-line overflow-hidden rounded-xl border border-line">
                  {itemNumbers.map((itemNumber) => {
                    const prior = priorFlags.get(itemNumber)!;
                    const item = ITEM_BY_NUMBER[itemNumber];
                    const expanded = expandedItem === itemNumber;
                    return (
                      <li key={itemNumber} className="bg-white">
                        <div className="flex items-stretch">
                          <button
                            type="button"
                            onClick={() => setExpandedItem(expanded ? null : itemNumber)}
                            aria-expanded={expanded}
                            className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left hover:bg-slate-bg"
                          >
                            <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md bg-maroon/10 px-1 text-xs font-bold text-maroon">
                              {itemNumber}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-ink">{item?.title}</span>
                              <span className="block truncate text-xs text-muted">
                                Last audit: {prior.riskControl || 'No risk'} · {prior.penalty || 'No penalty'}
                              </span>
                            </span>
                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className={'h-4 w-4 shrink-0 text-muted transition-transform ' + (expanded ? 'rotate-180' : '')}
                              aria-hidden="true"
                            >
                              <path d="M6 9l6 6 6-6" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                '/audits/' + auditId + '/sections/' + (item?.sectionId ?? section.id) + '#item-' + itemNumber,
                              )
                            }
                            className="shrink-0 border-l border-line px-3 text-xs font-semibold text-teal hover:bg-teal/5"
                            aria-label={'Open item ' + itemNumber}
                          >
                            Open ›
                          </button>
                        </div>
                        {expanded ? (
                          <p className="mx-3 mb-2 rounded-lg bg-maroon/5 px-3 py-2 text-sm text-ink">
                            {prior.details || 'No note recorded last time.'}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
