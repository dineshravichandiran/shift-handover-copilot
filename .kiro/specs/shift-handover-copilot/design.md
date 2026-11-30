# Design: Shift Handover Copilot

## Overview

A static single-page app (Vite + TypeScript, no runtime dependencies). A pure, framework-free
engine turns text into a `Brief`; a thin DOM layer renders it. Keeping the engine pure makes
the interesting logic fast to test, including with property-based tests.

```
notes text --parseNotes--> NoteItem[] --buildThreads--> Thread[] --buildBrief--> Brief
                                                                       |
                                                    renderMarkdown / renderSlack / DOM
```

## Components

| Module | Responsibility |
| --- | --- |
| `engine/parse.ts` | Line to `NoteItem`: time, ticket, severity, customer, owner, deadline, status, summary |
| `engine/thread.ts` | Group items by ticket; latest status wins; keep most severe level |
| `engine/brief.ts` | Assign sections, order by priority, compute stats, headline, due-soon |
| `engine/render.ts` | Markdown and Slack text output |
| `ui/dom.ts` | Safe element builder (text nodes only), clipboard, download, storage guards |
| `main.ts` | Wiring, live update on input |

## Data models

- `NoteItem`: line, raw, time, ticket, customer, severity, status, owner, due, subject, summary
- `Thread`: key, ticket, customer, severity (most severe), status (latest), owner, due, subject, firstTime, lastTime, updates
- `Brief`: shiftLabel, headline, sections (actFirst, doThisShift, watch, resolved, fyi), stats

## Correctness properties

Property-based tests (fast-check) check these for arbitrary generated notes:

1. `parseNotes` never throws and returns exactly one item per non-blank line. (Req 1.1, 1.6)
2. Every ticket in the input appears in exactly one thread. (Req 2.1)
3. Every thread lands in exactly one section. (Req 3.6)
4. An open P1/P2 thread is never outside "Act first". (Req 3.1)
5. Appending "<ticket> resolved" always resolves that ticket. (Req 2.3)
6. A thread's severity equals the minimum severity across its lines. (Req 2.2)
7. `buildBrief` is deterministic and the Markdown mentions every open ticket. (Req 4.1)

## Error handling

- Invalid times (for example 99:99) stay in the summary and are not treated as times.
- Unknown text becomes an FYI item.
- Clipboard failure falls back to a hidden textarea and `execCommand`; failure shows "Copy failed".
- Storage access is wrapped in try/catch.

## Security and privacy

No network calls. All user text goes through `createTextNode`. No analytics.

## Baseline and planned work

The repository starts empty apart from `.kiro/`. Task 0 builds the engine, tests and a first UI
from this design. The remaining tasks add stale-ticket detection, carry-over from a previous
handover, a themed "graveyard shift" skin, an accessibility pass, agent hooks, and release.
