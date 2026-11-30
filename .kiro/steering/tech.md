# Tech

- Vite + TypeScript (strict). No runtime dependencies unless there is a strong reason.
- Business logic lives in `src/engine` as pure functions. No DOM access there.
- UI builds elements with `h()` from `src/ui/dom.ts` (text nodes only). Never use `innerHTML` with user text.
- Tests: Vitest. Every behaviour in `requirements.md` needs a unit test, and invariants get a fast-check property test.
- Run `npm test` and `npm run build` before considering a task done.
- Keep functions small and named for what they decide; prefer data tables over long if-chains for pattern lists.
