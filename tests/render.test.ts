import { describe, expect, it } from 'vitest';
import { briefFromNotes, markdownFileName, renderMarkdown, renderSlack } from '../src/engine';

const NOTES = [
  '22:05 [Marlow Freight] INC-1 P1 API timeouts @mira by 06:00',
  'CS-2 P3 slow reports',
  'CHG-3 P4 renew certificate by 09:00',
  'REQ-4 resolved',
  'a plain reminder',
].join('\n');
const brief = briefFromNotes(NOTES, { shiftLabel: 'Night A', now: '05:00' });

describe('Requirement 4: share the brief (rendering)', () => {
  it('R4.1 Markdown contains every open ticket', () => {
    const md = renderMarkdown(brief);
    for (const ticket of ['INC-1', 'CS-2', 'CHG-3']) expect(md).toContain(ticket);
  });

  it('R4.1 Markdown uses headings, bold and bullets, and flags due soon', () => {
    const md = renderMarkdown(brief);
    expect(md).toContain('# Night A');
    expect(md).toContain('## Act first');
    expect(md).toContain('- **P1 \u00b7 INC-1** API timeouts');
    expect(md).toContain('DUE SOON');
  });

  it('R4.2 Slack text has no Markdown headings', () => {
    const slack = renderSlack(brief);
    expect(slack).not.toMatch(/^#/m);
    expect(slack).toContain('*Act first*');
    expect(slack).toContain('*P1 \u00b7 INC-1*');
    expect(slack).toContain('INC-1');
  });

  it('R4.2 Slack text has no Markdown headings even when the title starts with #', () => {
    const odd = briefFromNotes('INC-1 P1 a', { shiftLabel: '# Night' });
    expect(renderSlack(odd)).not.toMatch(/^#/m);
  });

  it('R4.3 the download name is a safe .md file name', () => {
    expect(markdownFileName(brief)).toBe('night-a.md');
    expect(markdownFileName(briefFromNotes('x', { shiftLabel: '../../etc/passwd' }))).toBe('etc-passwd.md');
    expect(markdownFileName(briefFromNotes('x', { shiftLabel: '***' }))).toBe('handover.md');
  });
});
