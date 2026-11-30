import { parseClock, parseNotes } from './parse';
import { buildThreads } from './thread';
import {
  SECTION_IDS,
  type Brief,
  type BriefEntry,
  type BriefOptions,
  type BriefStats,
  type SectionId,
  type Thread,
} from './types';

const DAY = 24 * 60;
const DUE_SOON_MINUTES = 120;
const STALE_MINUTES = 180;
const NO_DEADLINE = Number.MAX_SAFE_INTEGER;
const NO_SEVERITY = 5;

/** Decide which section a thread belongs in. */
export function sectionFor(thread: Thread): SectionId {
  const isTask = thread.needsAction || thread.due !== null;
  if (thread.ticket === null && thread.severity === null && !isTask) return 'fyi';
  if (thread.status === 'resolved') return 'resolved';
  if (thread.severity !== null && thread.severity <= 2) return 'actFirst';
  if (isTask) return 'doThisShift';
  return 'watch';
}

/** True when the deadline is 0 to 120 minutes after now, wrapping past midnight. */
export function isDueSoon(due: string | null, now: string | null | undefined): boolean {
  if (due === null || !now) return false;
  const dueMinutes = parseClock(due);
  const nowMinutes = parseClock(now);
  if (dueMinutes === null || nowMinutes === null) return false;
  return (dueMinutes - nowMinutes + DAY) % DAY <= DUE_SOON_MINUTES;
}

/** True when the last update was 180 or more minutes before now, wrapping past midnight. */
export function isStale(lastTime: string | null, now: string | null | undefined): boolean {
  if (lastTime === null || !now) return false;
  const lastMinutes = parseClock(lastTime);
  const nowMinutes = parseClock(now);
  if (lastMinutes === null || nowMinutes === null) return false;
  return (nowMinutes - lastMinutes + DAY) % DAY >= STALE_MINUTES;
}

function deadlineRank(due: string | null, nowMinutes: number | null): number {
  const minutes = due === null ? null : parseClock(due);
  if (minutes === null) return NO_DEADLINE;
  return nowMinutes === null ? minutes : (minutes - nowMinutes + DAY) % DAY;
}

function byPriority(nowMinutes: number | null) {
  return (a: Thread, b: Thread): number =>
    (a.severity ?? NO_SEVERITY) - (b.severity ?? NO_SEVERITY) ||
    deadlineRank(a.due, nowMinutes) - deadlineRank(b.due, nowMinutes) ||
    a.updates[0].line - b.updates[0].line;
}

function computeStats(sections: Brief['sections']): BriefStats {
  const open = [...sections.actFirst, ...sections.doThisShift, ...sections.watch];
  return {
    open: open.length,
    p1: open.filter((t) => t.severity === 1).length,
    p2: open.filter((t) => t.severity === 2).length,
    needAction: sections.actFirst.length + sections.doThisShift.length,
    resolved: sections.resolved.length,
    stale: open.filter((t) => t.stale).length,
    fyi: sections.fyi.length,
    total: SECTION_IDS.reduce((sum, id) => sum + sections[id].length, 0),
  };
}

function makeHeadline(stats: BriefStats): string {
  if (stats.total === 0) return 'Nothing to hand over yet.';
  const base = `${stats.open} open, ${stats.p1} P1, ${stats.p2} P2, ${stats.needAction} need action, ${stats.resolved} resolved`;
  return stats.stale > 0 ? `${base}, ${stats.stale} stale` : base;
}

/** Group threads into sections, order them and compute the headline. */
export function buildBrief(threads: Thread[], options: BriefOptions = {}): Brief {
  const now = options.now ?? null;
  const nowMinutes = now === null ? null : parseClock(now);
  const previousOpen = new Set(options.previousOpen ?? []);
  const sections: Brief['sections'] = { actFirst: [], doThisShift: [], watch: [], resolved: [], fyi: [] };
  for (const thread of threads) {
    const id = sectionFor(thread);
    const isOpen = thread.status === 'open';
    const entry: BriefEntry = {
      ...thread,
      dueSoon: isOpen && isDueSoon(thread.due, now),
      stale: isOpen && id !== 'fyi' && isStale(thread.lastTime, now),
      carriedOver: thread.ticket !== null && previousOpen.has(thread.ticket),
    };
    sections[id].push(entry);
  }
  for (const id of SECTION_IDS) sections[id].sort(byPriority(nowMinutes));
  const stats = computeStats(sections);
  return {
    shiftLabel: options.shiftLabel?.trim() || 'Shift handover',
    headline: makeHeadline(stats),
    sections,
    stats,
  };
}

/** Notes text to Brief in one step. */
export function briefFromNotes(text: string, options: BriefOptions = {}): Brief {
  return buildBrief(buildThreads(parseNotes(text)), options);
}

/** True when there is nothing to hand over. */
export function isEmpty(brief: Brief): boolean {
  return brief.stats.total === 0;
}
