/** Fictional night shift. Every customer, ticket and person here is invented. */
export const SAMPLE_TITLE = 'Night shift: Tuesday into Wednesday';

/**
 * The sample clock starts one minute before INC-4821 turns stale. Its last update is 02:00,
 * so moving the clock from 04:59 to 05:00 is exactly 180 minutes and the ghost appears.
 */
export const SAMPLE_NOW = '04:59';


/**
 * Fictional handover from Tuesday evening, the shift before this one. INC-4821, REQ-2088 and TKT-7755 were open,
 * so they show as carried over. CS-1050 was resolved. CHG-3302 is only mentioned in a
 * description, so it is not carried over.
 */
export const SAMPLE_PREVIOUS = [
  '# Tuesday evening shift',
  '',
  '3 open, 1 P1, 0 P2, 2 need action, 1 resolved',
  '',
  '## Act first',
  '- **P1 \u00b7 INC-4821** payments API timeouts (Marlow Freight, @mira, due by 06:00) Latest: waiting on CHG-3302 approvals.',
  '',
  '## Do this shift',
  '- **REQ-2088** new VPN accounts for onboarding (@priya)',
  '',
  '## Keep an eye on',
  '- **P4 \u00b7 TKT-7755** printer firmware question (Quillon Labs)',
  '',
  '## Resolved',
  '- **P2 \u00b7 CS-1050** card reader firmware rollout',
].join('\n');

export const SAMPLE_NOTES = [
  '22:05 [Marlow Freight] INC-4821 P1 payments API timeouts, @mira investigating',
  '22:40 CS-1190 [Bluebird Bakery] P3 login emails delayed, @tomas to follow up by 07:30',
  '23:15 INC-4821 failover applied, still failing for about 5% of requests. Needs rollback decision by 06:00',
  '00:30 CHG-3302 P2 database patch window moved to 03:00, please confirm approvals by 02:30',
  '01:10 TKT-7755 [Quillon Labs] P4 printer firmware question, waiting on vendor',
  '01:45 CS-1190 resolved, customer confirmed emails are arriving',
  '02:00 INC-4821 vendor call booked for the rollback, @mira waiting on a callback',
  '02:20 REQ-2088 new VPN accounts for onboarding, @priya to check by 08:00',
  '03:05 Reminder: dashboard Wi-Fi is flaky in the east wing',
].join('\n');
