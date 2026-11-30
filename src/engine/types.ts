export type Severity = 1 | 2 | 3 | 4;
export type Status = 'open' | 'resolved';

export interface NoteItem {
  /** 1-based line number in the original text (blank lines are counted). */
  line: number;
  raw: string;
  /** Leading time as HH:MM, or null. */
  time: string | null;
  /** Normalised PREFIX-NUMBER, or null. */
  ticket: string | null;
  /** First customer on the line, or null. */
  customer: string | null;
  /** Every customer on the line, in order, from [brackets] and "cust: name". */
  customers: string[];
  severity: Severity | null;
  /** State stated by this line, or null when the line says nothing about state. */
  status: Status | null;
  owner: string | null;
  /** Deadline as HH:MM from "by HH:MM", or null. */
  due: string | null;
  /** Summary with ticket, severity, customer, owner and deadline removed. */
  subject: string;
  /** The line without its leading time. */
  summary: string;
  /** True when the line reads like a task for someone. */
  action: boolean;
}

export interface Thread {
  /** Ticket id, or `line-N` for a line without a ticket. */
  key: string;
  ticket: string | null;
  /** First customer of the newest line that names one. */
  customer: string | null;
  /** Every customer named on any line of the thread, in order, without repeats. */
  customers: string[];
  /** Most severe (lowest number) across all lines. */
  severity: Severity | null;
  /** Decided by the latest line that states a status; open when none does. */
  status: Status;
  owner: string | null;
  due: string | null;
  subject: string;
  /** Subject of the newest line when it adds to the first one. */
  latest: string | null;
  needsAction: boolean;
  firstTime: string | null;
  lastTime: string | null;
  updates: NoteItem[];
}

export const SECTION_IDS = ['actFirst', 'doThisShift', 'watch', 'resolved', 'fyi'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export const SECTION_TITLES: Record<SectionId, string> = {
  actFirst: 'Act first',
  doThisShift: 'Do this shift',
  watch: 'Keep an eye on',
  resolved: 'Resolved',
  fyi: 'FYI',
};

export const SEVERITY_NAMES: Record<Severity, string> = {
  1: 'Critical',
  2: 'High',
  3: 'Medium',
  4: 'Low',
};

export interface BriefEntry extends Thread {
  dueSoon: boolean;
  /** Open for 180 minutes or more since the last recorded update. Needs a current time. */
  stale: boolean;
  /** The ticket was open at the start of the shift, per the previous handover. */
  carriedOver: boolean;
}

export interface BriefStats {
  open: number;
  p1: number;
  p2: number;
  needAction: number;
  resolved: number;
  /** Open threads flagged stale. */
  stale: number;
  fyi: number;
  total: number;
}

export interface Brief {
  shiftLabel: string;
  headline: string;
  sections: Record<SectionId, BriefEntry[]>;
  stats: BriefStats;
}

export interface BriefOptions {
  shiftLabel?: string;
  /** Normalised ticket ids that were open in the previous handover. */
  previousOpen?: readonly string[];
  /** Current time as HH:MM. Enables due-soon flags. */
  now?: string | null;
}
