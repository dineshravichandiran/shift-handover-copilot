# Graveyard Shift — The Haunted Handover Copilot

Paste messy shift notes. Get a short, prioritised handover brief that the next engineer can read in under a minute.

[Open the live demo](https://shift-handover-copilot.vercel.app/)

![Fictional shift at 05:00 showing the stale P1 incident and carried-over work](docs/graveyard-shift-demo.jpg)

## The story

Teams that run 24x7 shifts (NOC, SRE, support) hand work over in free-text notes. Tickets are scattered across lines, later updates contradict earlier ones, and the one P1 that matters is buried. Graveyard Shift folds every update into one entry per ticket, puts the urgent work first, and flags work that is being forgotten. A small ghost sits on every open ticket that nobody has touched for three hours.

- **One entry per ticket.** The latest line decides the status, and the most severe level wins.
- **Five sections.** Act first (open P1 and P2), Do this shift, Keep an eye on, Resolved and FYI.
- **Due soon.** An open deadline within two hours, including across midnight.
- **Stale, with a ghost.** An open ticket whose last update is 180 minutes or more before the current time. The word "Stale" is always shown; the ghost is decoration.
- **Carried over.** Paste the previous handover and its open tickets are marked.
- **Share.** Copy Markdown, copy for Slack, or download a `.md` file.
- **Two themes.** A deep indigo graveyard theme by default, and a light theme. The choice is remembered.

## Privacy

- The app processes and stores notes entirely in your browser. The production build has zero runtime dependencies.
- The sample uses fictional customers, tickets and people.
- Drafts stay local to this browser. Your notes, shift title, current time, previous handover and theme are kept in this browser's local storage so a reload does not lose them. **Clear** empties the editors; clearing the site's data in your browser removes everything. If storage is blocked, the app still works and simply does not save.

## 30-second judge walkthrough

1. Open the app. It starts in the graveyard theme.
2. Click **Load sample shift**, the first button above the editors.
3. In the brief, find **INC-4821** under **Act first**. It carries **P1 Critical**, **Due soon** and **Carried over**.
4. Change the **Current time** from `04:59` to `05:00`. INC-4821 gets the **Stale** chip with the ghost, because its last update was at 02:00, exactly 180 minutes earlier. The headline's stale count goes from 2 to 3.
5. Click **Copy for Slack** and paste into a local text editor. The `Alt+Shift+S` shortcut works with focus outside the editors.

## Demo script (about 2 minutes 45 seconds)

Use the exact sequence below. It is the same one the tests cover.

| Time | Do | Say, and what to expect |
| --- | --- | --- |
| 0:00 | Open the app on the empty screen. | "Shift handovers live in messy notes, and the P1 gets buried. This turns them into a brief you can read in a minute. Everything runs in the browser." |
| 0:20 | Click **Load sample shift**. | "Nine lines of fictional notes, plus last shift's handover." The headline reads `4 open, 1 P1, 1 P2, 3 need action, 1 resolved, 2 stale`. The previous handover opens and says `3 open tickets read`. |
| 0:45 | Point at **INC-4821** in **Act first**. | "The P1 is first. It is due soon, and the Carried over chip shows it was already open at the start of the shift." |
| 1:15 | Change **Current time** from `04:59` to `05:00`. | "Its last update was 02:00. At exactly three hours it turns stale." The ghost and the **Stale** chip appear, and the headline now ends `3 stale`. |
| 1:45 | Click at the end of **Shift notes** and append `05:00 INC-4821 resolved, vendor restored service`. | "The latest line wins." INC-4821 moves to **Resolved**. The headline reads `3 open, 0 P1, 1 P2, 2 need action, 2 resolved, 2 stale`. |
| 2:15 | Click **Copy for Slack** and paste it into a local text editor. | "Ready to share." INC-4821 appears under `*Resolved*`, still marked CARRIED OVER. |
| 2:35 | Optional: click **Switch to light theme**. | "Local, private and no sign-in." |

## Install, test and build

```bash
npm ci             # install dev dependencies from package-lock.json
npm run dev        # local dev server
npm test           # unit, UI and property tests (565 at the time of writing)
npm run build      # type-check, then build to dist/
npm run preview    # serve the production build locally
```

### Node.js version

Use **Node.js ^22.22.2, ^24.15.0 or >=26** to install, test and build. This comes from the `engines.node` fields of the installed packages. Tested on Node v22.23.2 with npm 10.9.8.

| Package | Installed | `engines.node` |
| --- | --- | --- |
| jsdom | 31.0.1 | `^22.22.2 \|\| ^24.15.0 \|\| >=26.0.0` |
| vitest | 5.1.2 | `^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0` |
| vite | 8.4.0 | `^20.19.0 \|\| >=22.12.0` |
| typescript | 7.0.2 | `>=16.20.0` |
| fast-check | 4.11.0 | `>=12.17.0` |

jsdom sets the minimum Node version for a fresh install and test run.

## Project structure

```
src/engine/    pure logic, no DOM: types, parse, thread, brief, render, carryover, sample
src/ui/        dom helpers, view, theme, shortcuts, style.css
src/main.ts    wiring only
tests/         unit, UI and fast-check property tests
.kiro/         specs, steering and hooks
index.html     page shell
```

The engine parses notes into items, groups them into ticket threads, and classifies the threads into a brief. The view and both export formats use the same brief.

The design is in `.kiro/specs/shift-handover-copilot/` (`requirements.md`, `design.md`, `tasks.md`).

### Keyboard shortcuts

`Alt+Shift+M` copies Markdown and `Alt+Shift+S` copies for Slack (`Option+Shift` on a Mac). They do nothing while you are typing in a field, during IME composition, or when there is nothing to hand over.

## Kiro hooks

Two hooks live in `.kiro/hooks/`. Kiro loads hooks when a session starts.

| Hook | Fires when | Does |
| --- | --- | --- |
| `engine-tests-on-save.json` | A `.ts` file under `src/engine` is saved | Runs `npm test`, including the property tests |
| `requirements-coverage-audit.json` | `.kiro/specs/shift-handover-copilot/requirements.md` is saved | Runs a read-only audit. It lists every numbered acceptance criterion, finds the test that covers it, and flags anything missing. It never edits files. |

## Deploy to Vercel (static)

The app is a static Vite build with no server code, so no functions or environment variables are needed.

1. Import the repository into Vercel as a new project.
2. Use these settings:
   - **Framework Preset:** Vite
   - **Install Command:** `npm ci`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Node.js Version:** 22.x
3. Deploy. `vite.config.ts` sets `base: './'`, so assets load from relative paths.
4. Open the live URL in a private window to confirm it works without signing in, then run the 30-second walkthrough.

## License

MIT. See [LICENSE](LICENSE).
