# Structure

```
src/engine/   pure logic: types, parse, thread, brief, render, sample
src/ui/       dom helpers and styles
src/main.ts   wiring only
tests/        unit and property tests, one file per engine area
.kiro/        specs, steering and hooks
```

- New engine behaviour: add types first, then the function, then tests, then UI.
- One exported concept per function; export public API through `src/engine/index.ts`.
- Update `.kiro/specs/shift-handover-copilot/` when behaviour changes.
