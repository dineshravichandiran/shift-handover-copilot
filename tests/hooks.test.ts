import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const HOOKS_DIR = join(ROOT, '.kiro', 'hooks');

interface Hook {
  name: string;
  trigger: string;
  description?: string;
  matcher: string;
  action: { type: string; command?: string; prompt?: string; timeout?: number };
}

interface HookFile {
  version: string;
  hooks: Hook[];
}

function load(file: string): HookFile {
  return JSON.parse(readFileSync(join(HOOKS_DIR, file), 'utf8')) as HookFile;
}

const ENGINE_FILE = 'engine-tests-on-save.json';
const AUDIT_FILE = 'requirements-coverage-audit.json';
const engineHook = () => load(ENGINE_FILE).hooks[0];
const auditHook = () => load(AUDIT_FILE).hooks[0];
const matches = (hook: Hook, path: string) => new RegExp(hook.matcher).test(path);

describe('Task 6: hook files', () => {
  it('has exactly the two requested hook files', () => {
    expect(readdirSync(HOOKS_DIR).sort()).toEqual([ENGINE_FILE, AUDIT_FILE].sort());
  });

  it.each([ENGINE_FILE, AUDIT_FILE])('%s uses the native versioned format with one PostFileSave hook', (file) => {
    const parsed = load(file);
    expect(Object.keys(parsed).sort()).toEqual(['hooks', 'version']);
    expect(parsed.version).toBe('v1');
    expect(parsed.hooks).toHaveLength(1);
    const [hook] = parsed.hooks;
    expect(hook.trigger).toBe('PostFileSave');
    expect(hook.name.trim()).not.toBe('');
    expect(hook.description?.trim()).toBeTruthy();
    expect(typeof hook.matcher).toBe('string');
    expect(() => new RegExp(hook.matcher)).not.toThrow();
    expect(['command', 'agent']).toContain(hook.action.type);
  });

  it.each([ENGINE_FILE, AUDIT_FILE])('%s is enabled: nothing in it switches the hook off', (file) => {
    const text = readFileSync(join(HOOKS_DIR, file), 'utf8');
    expect(text).not.toMatch(/"(enabled|disabled|skip|off)"\s*:\s*(false|true)/);
    expect(load(file).hooks.every((hook) => hook.trigger && hook.action)).toBe(true);
  });
});

describe('Task 6: engine tests hook', () => {
  it('runs npm test, with a timeout that leaves room for the property tests', () => {
    const { action } = engineHook();
    expect(action.type).toBe('command');
    expect(action.command).toBe('npm test');
    expect(action.timeout).toBeGreaterThanOrEqual(60);
  });

  it('npm test runs the whole suite, including the fast-check property tests', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(pkg.scripts.test).toBe('vitest run');
    const config = readFileSync(join(ROOT, 'vite.config.ts'), 'utf8');
    expect(config).toContain("include: ['tests/**/*.test.ts']");
    expect(existsSync(join(ROOT, 'tests', 'properties.test.ts'))).toBe(true);
    expect(readFileSync(join(ROOT, 'tests', 'properties.test.ts'), 'utf8')).toContain("from 'fast-check'");
  });

  it.each([
    'src/engine/parse.ts',
    'src/engine/index.ts',
    '/Users/someone/work/shift-handover-copilot/src/engine/brief.ts',
    'C:\\work\\shift-handover-copilot\\src\\engine\\thread.ts',
    'src/engine/nested/deeper.ts',
  ])('fires for %s', (path) => {
    expect(matches(engineHook(), path)).toBe(true);
  });

  it.each([
    'src/ui/dom.ts',
    'src/main.ts',
    'tests/parse.test.ts',
    'tests/properties.test.ts',
    'src/engine.ts',
    'src/engineering/notes.ts',
    'src/engine/readme.md',
    'src/engine/',
    'xsrc/engine/parse.ts',
    'node_modules/some-package/src/engine/index.ts',
    '.kiro/specs/shift-handover-copilot/requirements.md',
    'package.json',
  ])('does not fire for %s', (path) => {
    expect(matches(engineHook(), path)).toBe(false);
  });
});

describe('Task 6: requirements coverage audit hook', () => {
  it('fires only for the requirements file of this spec', () => {
    const hook = auditHook();
    for (const path of [
      '.kiro/specs/shift-handover-copilot/requirements.md',
      `${ROOT}/.kiro/specs/shift-handover-copilot/requirements.md`,
      'C:\\work\\app\\.kiro\\specs\\shift-handover-copilot\\requirements.md',
    ]) {
      expect(matches(hook, path), path).toBe(true);
    }
    for (const path of [
      '.kiro/specs/shift-handover-copilot/design.md',
      '.kiro/specs/shift-handover-copilot/tasks.md',
      '.kiro/specs/other-spec/requirements.md',
      '.kiro/steering/product.md',
      'requirements.md',
      'docs/requirements.md',
      'src/engine/parse.ts',
      '.kiro/specs/shift-handover-copilot/requirements.md.bak',
      'x.kiro/specs/shift-handover-copilot/requirements.md',
    ]) {
      expect(matches(hook, path), path).toBe(false);
    }
  });

  it('does not fire for the engine files or the other way round', () => {
    expect(matches(engineHook(), '.kiro/specs/shift-handover-copilot/requirements.md')).toBe(false);
    expect(matches(auditHook(), 'src/engine/parse.ts')).toBe(false);
  });

  it('is an agent prompt, so it runs no command of its own', () => {
    const { action } = auditHook();
    expect(action.type).toBe('agent');
    expect(action.command).toBeUndefined();
    expect(action.prompt?.length).toBeGreaterThan(200);
  });

  it('asks for a read-only audit of every numbered criterion and forbids edits', () => {
    const prompt = auditHook().action.prompt ?? '';
    expect(prompt).toMatch(/READ-ONLY/);
    expect(prompt).toMatch(/Do not edit, create, move or delete any file/);
    expect(prompt).toMatch(/no git add, commit, checkout or stash/);
    expect(prompt).toMatch(/every numbered acceptance criterion/);
    expect(prompt).toContain('.kiro/specs/shift-handover-copilot/requirements.md');
    expect(prompt).toMatch(/search the files in tests\//);
    for (const status of ['COVERED', 'PARTIAL', 'MISSING']) expect(prompt).toContain(status);
    expect(prompt).toMatch(/Only suggest the test\. Do not write it\./);
    expect(prompt).toMatch(/no file was changed/);
  });

  it('only mentions changing files in order to forbid it', () => {
    const prompt = auditHook().action.prompt ?? '';
    const sentences = prompt.split(/(?<=[.:])\s+/);
    const writing = sentences.filter((sentence) => /\b(edit|create|write|writes|modify|update|append|delete|move)\b/i.test(sentence));
    expect(writing.length).toBeGreaterThan(0);
    for (const sentence of writing) {
      expect(sentence, sentence).toMatch(/\b(do not|don't|never)\b|\bonly suggest\b|\bno file was changed\b/i);
    }
  });
});

describe('Task 6: the audit has something to find', () => {
  const requirements = readFileSync(join(ROOT, '.kiro', 'specs', 'shift-handover-copilot', 'requirements.md'), 'utf8');

  /** Every numbered acceptance criterion, as "<requirement>.<criterion>". */
  function criteria(): string[] {
    const found: string[] = [];
    let requirement = 0;
    let inCriteria = false;
    for (const line of requirements.split(/\r?\n/)) {
      const heading = /^### Requirement (\d+):/.exec(line);
      if (heading) {
        requirement = Number(heading[1]);
        inCriteria = false;
      } else if (/^#### Acceptance criteria/.test(line)) {
        inCriteria = true;
      } else if (/^#{1,4} /.test(line)) {
        inCriteria = false;
      }
      const numbered = /^(\d+)\. /.exec(line);
      if (inCriteria && numbered) found.push(`${requirement}.${numbered[1]}`);
    }
    return found;
  }

  function labelled(): Set<string> {
    const labels = new Set<string>();
    for (const file of readdirSync(join(ROOT, 'tests')).filter((name) => name.endsWith('.test.ts'))) {
      const text = readFileSync(join(ROOT, 'tests', file), 'utf8');
      for (const match of text.matchAll(/\bR(\d+\.\d+)\b/g)) labels.add(match[1]);
    }
    return labels;
  }

  it('finds all 31 numbered criteria in requirements.md', () => {
    const all = criteria();
    expect(all).toHaveLength(31);
    expect(new Set(all).size).toBe(31);
    expect(all[0]).toBe('1.1');
    expect(all[all.length - 1]).toBe('6.4');
  });

  it('has at least one test labelled with each criterion', () => {
    const labels = labelled();
    const missing = criteria().filter((criterion) => !labels.has(criterion));
    expect(missing).toEqual([]);
  });
});
