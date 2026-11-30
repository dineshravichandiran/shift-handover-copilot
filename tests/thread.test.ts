import { describe, expect, it } from 'vitest';
import { buildThreads, parseNotes } from '../src/engine';

const threadsOf = (text: string) => buildThreads(parseNotes(text));

describe('Requirement 2: fold updates into one thread per ticket', () => {
  it('R2.1 groups lines that share a ticket id, in note order', () => {
    const threads = threadsOf('INC-1 first\nCS-2 other\nINC-1 second\ninc 1 third');
    expect(threads).toHaveLength(2);
    expect(threads[0].ticket).toBe('INC-1');
    expect(threads[0].updates.map((u) => u.line)).toEqual([1, 3, 4]);
    expect(threads[1].ticket).toBe('CS-2');
  });

  it('R2.1 keeps lines without a ticket as separate threads', () => {
    expect(threadsOf('one\ntwo')).toHaveLength(2);
  });

  it('R2.2 keeps the most severe level', () => {
    expect(threadsOf('INC-1 P3 slow\nINC-1 P1 now down\nINC-1 P2 partly back')[0].severity).toBe(1);
  });

  it('R2.2 does not lose a severity when a later line has none', () => {
    expect(threadsOf('INC-1 P2 slow\nINC-1 update')[0].severity).toBe(2);
  });

  it('R2.3 uses the latest line to decide status', () => {
    expect(threadsOf('INC-1 P2 down\nINC-1 resolved')[0].status).toBe('resolved');
    expect(threadsOf('INC-1 resolved\nINC-1 P2 down again, investigating')[0].status).toBe('open');
  });

  it('R2.3 keeps the earlier status when the latest line says nothing about state', () => {
    expect(threadsOf('INC-1 fixed\nINC-1 postmortem scheduled')[0].status).toBe('resolved');
  });

  it('R2.3 treats a thread with no status as open', () => {
    expect(threadsOf('INC-1 P3 slow')[0].status).toBe('open');
  });

  it.each([
    'INC-1 not resolved yet',
    'INC-1 unresolved',
    'INC-1 reopened',
    'INC-1 re-opened',
    'INC-1 not fixed',
    'INC-1 P1 not fully resolved',
    'INC-1 not yet fully closed',
  ])(
    'R2.4 treats "%s" as open',
    (line) => {
      expect(threadsOf(`INC-1 resolved\n${line}`)[0].status).toBe('open');
    },
  );
});
