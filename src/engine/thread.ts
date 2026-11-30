import type { NoteItem, Severity, Thread } from './types';

function lastValue<T>(items: NoteItem[], pick: (item: NoteItem) => T | null): T | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const value = pick(items[i]);
    if (value !== null) return value;
  }
  return null;
}

function mostSevere(items: NoteItem[]): Severity | null {
  const levels = items.flatMap((item) => (item.severity === null ? [] : [item.severity]));
  return levels.length > 0 ? (Math.min(...levels) as Severity) : null;
}

function firstSubject(items: NoteItem[]): string {
  return items.find((item) => item.subject !== '')?.subject ?? '';
}

function latestSubject(items: NoteItem[], subject: string): string | null {
  const newest = items[items.length - 1].subject;
  return items.length > 1 && newest !== '' && newest !== subject ? newest : null;
}

function makeThread(key: string, updates: NoteItem[]): Thread {
  const subject = firstSubject(updates);
  return {
    key,
    ticket: updates[0].ticket,
    customer: lastValue(updates, (i) => i.customer),
    severity: mostSevere(updates),
    status: lastValue(updates, (i) => i.status) ?? 'open',
    owner: lastValue(updates, (i) => i.owner),
    due: lastValue(updates, (i) => i.due),
    subject,
    latest: latestSubject(updates, subject),
    needsAction: updates.some((i) => i.action),
    firstTime: updates.find((i) => i.time !== null)?.time ?? null,
    lastTime: lastValue(updates, (i) => i.time),
    updates,
  };
}

/** One thread per ticket in note order. A line without a ticket is its own thread. */
export function buildThreads(items: NoteItem[]): Thread[] {
  const groups = new Map<string, NoteItem[]>();
  for (const item of items) {
    const key = item.ticket ?? `line-${item.line}`;
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return [...groups].map(([key, updates]) => makeThread(key, updates));
}
