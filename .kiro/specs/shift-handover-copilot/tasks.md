# Implementation plan

The project starts empty apart from this `.kiro` folder. Task 0 builds the baseline from
`requirements.md` and `design.md`. Tasks 1 to 7 then extend and harden it.

- [x] 0. Build the baseline engine, UI and tests
  - Scaffold a Vite + TypeScript (strict) project with Vitest and fast-check, following `steering/tech.md` and `steering/structure.md`
  - Implement `src/engine` (types, parse, thread, brief, render, sample) as described in `design.md`
  - Implement the two-panel UI (`src/main.ts`, `src/ui/dom.ts`, `src/ui/style.css`): notes input, shift title, current-time input, brief output, copy and download actions
  - Add unit tests for every acceptance criterion in `requirements.md`, and one property test for each of the seven correctness properties in `design.md`
  - Add a fictional sample night shift (no real customers, tickets or people)
  - _Requirements: 1 to 6_

- [x] 1. Add stale-ticket detection
  - Add a `stale` flag to open threads with no update for 3 or more hours before the current time (wrap past midnight)
  - Show a "Stale" chip and count it in the headline
  - Add unit tests and a property test: an open thread whose last update is within 3 hours is never stale
  - _Requirements: 3.8, 3.9_

- [x] 2. Carry over open items from the previous handover
  - Accept a pasted previous brief (Markdown) and extract its open ticket ids
  - Mark threads that were already open at the start of the shift as "Carried over"
  - Add a round-trip property test: `parse(renderMarkdown(brief))` finds every open ticket of `brief`
  - _Requirements: 2.1, 4.1_

- [x] 3. Harden the parser with more real-world patterns
  - Support "P-1", "Sev 2", "Priority 1", and times like "3:05pm"
  - Support multiple customers in brackets and "cust: name" forms
  - Add table-driven tests for each new pattern; keep property 1 green
  - _Requirements: 1.2 to 1.6_

- [ ] 4. Graveyard-shift theme
  - Add a themed skin (fog, ghost mark, subtle glow) toggled by a button and remembered
  - Keep contrast above WCAG AA and respect reduced motion
  - _Requirements: 6.1 to 6.4_

- [ ] 5. Accessibility and keyboard pass
  - Keyboard shortcuts for copy actions; verify focus order and labels
  - Check contrast of every chip and section colour
  - _Requirements: 6.1 to 6.3_

- [ ] 6. Agent hooks for the workflow
  - Hook: run the test suite when a file under `src/engine` is saved
  - Hook: when `requirements.md` changes, check each requirement still maps to a test
  - _Requirements: all_

- [ ] 7. Release
  - Write the README with screenshots and a demo script
  - Deploy the static build and confirm it works with no login
  - Record the demo (under three minutes) and publish the write-up
