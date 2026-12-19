'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { plan, resolveSkills } = require('../scripts/codex/adapt');
const { lookup } = require('../scripts/codex/lookup');

test('discovery is selective, opt-out works and prompts stay local', () => {
  for (const prompt of ['ECC adapt', 'ECC /project-init', 'Подбери навык для анализа', 'Адаптируй агентов под Codex',
    'Настрой ECC для проекта', 'Find a skill for parsing PRIVATE', 'ECC skill missing-local-candidate']) {
    assert.match(lookup(prompt), /codex-adapt/);
    assert.doesNotMatch(lookup(prompt), /PRIVATE/);
  }
  for (const prompt of ['hello', 'fix Python', 'не ищи навыки', 'skip routing ECC adapt', 'ECC skill ../bad',
    'Настрой ECC', 'Настрой плагин ECC', 'configure ECC'])
    assert.equal(lookup(prompt), '');
});

test('preview reuses local capabilities, protects settings and stays idempotent', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-plan-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (name, data) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  };
  put('pyproject.toml', '');
  put('frontend/package.json', '{"dependencies":{"react":"18"}}');
  put('.codex/config.toml', 'model="PRIVATE"');
  put('AGENTS.md', 'PRIVATE `ecc:verification-loop` `unrelated-command`');
  put('.codex/agents/team_review.toml', 'name="team_review"\nsandbox_mode="read-only"\ndescription="Review"\ndeveloper_instructions="PRIVATE"');
  put('.codex/hooks.json', '{"hooks":{"PreToolUse":[{"hooks":[{"command":"PRIVATE"}]}]}}');
  put('.agents/skills/custom/SKILL.md', '---\nname: custom\ndescription: PRIVATE\n---');
  put('.agents/skills/verification-loop/SKILL.md', 'shadow');
  put('.codex/plugins/cache/old/skills/gone/SKILL.md', 'stale');
  put('.codex/ecc-user-skills', 'technical\nunknown-capability\n');
  put('.codex/skills/personal/SKILL.md', 'PRIVATE');
  put('.codex/skills/technical/SKILL.md', 'allowed');
  const scoped = resolveSkills(root, ['personal', 'technical'], root);
  assert.deepEqual(scoped.personal, { source: 'excluded' });
  assert.equal(scoped.technical.source, 'user');
  const resolved = resolveSkills(root, ['custom', 'ecc:verification-loop', 'ecc:verification-loop',
    'ecc:gone', 'other:custom'], root);
  assert.deepEqual(Object.keys(resolved), ['custom', 'ecc:verification-loop', 'ecc:gone', 'other:custom']);
  assert.equal(resolved['ecc:verification-loop'].path, path.resolve(__dirname, '../skills/verification-loop/SKILL.md'));
  assert.equal(resolved['ecc:gone'].source, 'adapt');
  assert.equal(resolved['other:custom'].source, 'session');
  const both = plan(root, ['verification-loop', 'ecc:verification-loop'], root).skills;
  assert.equal(both['verification-loop'], 'project');
  assert.equal(both['ecc:verification-loop'], 'ecc');
  const aliases = resolveSkills(root, ['python-testing', 'ecc:python-testing'], root);
  assert.equal(Object.keys(aliases).length, 1);
  assert.equal(plan(root, ['python-testing'], root).skills['ecc:python-testing'], undefined);
  assert.throws(() => resolveSkills(root, ['ecc:../bad'], root));
  const before = fs.readdirSync(root, { recursive: true });
  const result = plan(root, ['custom', 'python-testing', 'unknown-capability'], root);
  assert.deepEqual(result, plan(root, ['custom', 'python-testing', 'unknown-capability'], root));
  assert.deepEqual(fs.readdirSync(root, { recursive: true }), before);
  assert.equal(result.skills.custom, 'project');
  assert.equal(result.skills['verification-loop'], 'ecc');
  assert.equal(result.skills['unrelated-command'], undefined);
  assert.equal(result.skills['python-testing'], 'ecc');
  assert.equal(result.skills['unknown-capability'], 'scout');
  assert.ok(result.stack.includes('python') && result.stack.includes('react'));
  assert.ok(result.reviewers.includes('team_review'));
  assert.equal(result.hooks.PreToolUse, 'project');
  assert.equal(result.hooks.SessionStart, 'plugin');
  assert.equal(result.settings['.codex/config.toml'], 'preserve');
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE/);
  const invoke = () => require('node:child_process').execFileSync(process.execPath,
    [path.resolve(__dirname, '../scripts/codex/lookup.js')], {
      cwd: root, encoding: 'utf8',
      input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: 'ECC adapt PRIVATE' }),
    });
  const context = invoke();
  assert.match(context, /1 read-only role definitions, 1 project hook events/);
  assert.doesNotMatch(context, /PRIVATE|team_review/);
  assert.throws(() => plan(root, ['../bad'], root));
  put('.codex/hooks.json', 'bad');
  assert.throws(() => plan(root, [], root));
  assert.match(invoke(), /preview unavailable/);
});
