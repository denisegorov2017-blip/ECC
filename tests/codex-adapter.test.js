'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');

test('lesson loop is scoped to protected projects and substantive work', t => {
  const { lessonContext } = require('../scripts/codex/lookup');
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-lesson-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const vault = path.join(cwd, '.ecc/memory/project');
  const task = 'Ускорь обмен и сравни с прошлым прогоном PRIVATE';
  assert.equal(lessonContext(task, cwd), '');
  fs.mkdirSync(vault, { recursive: true });
  fs.writeFileSync(path.join(vault, '.gitignore'), '*\r\n!.gitignore\r\n');
  for (const prompt of ['hello', 'fix this without memory', 'исправь без памяти', task + ' не сохраняй']) {
    assert.equal(lessonContext(prompt, cwd), '');
  }
  for (const prompt of [task, 'Fix the regression and verify']) {
    const hint = lessonContext(prompt, cwd);
    assert.match(hint, /agent-self-evaluation/);
    assert.match(hint, /--scope project --kind lesson/);
    assert.match(hint, /evidence/);
    assert.doesNotMatch(hint, /PRIVATE/);
  }
  assert.deepEqual(fs.readdirSync(vault), ['.gitignore']);
  fs.writeFileSync(path.join(vault, '.gitignore'), '!*.json');
  assert.equal(lessonContext(task, cwd), '');
});

test('lookup trace is opt-in and excludes user data', t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-log-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const file = path.join(home, '.codex', 'log', 'ecc-hooks.jsonl');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const submit = prompt => execFileSync(process.execPath, ['scripts/codex/lookup.js'], {
    cwd: root, env: { ...process.env, HOME: home, USERPROFILE: home, PLUGIN_ROOT: '' }, encoding: 'utf8',
    input: JSON.stringify({ session_id: '00000000-0000-0000-0000-000000000002', hook_event_name: 'UserPromptSubmit', prompt })
  });
  assert.equal(submit('PRIVATE'), '');
  assert.equal(fs.existsSync(file), false);
  fs.writeFileSync(file, '');
  assert.equal(submit('PRIVATE'), '');
  assert.ok(submit('ECC /python-review'));
  const rows = fs.readFileSync(file, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(rows.map(row => row.result), ['quiet', 'hint']);
  assert.doesNotMatch(JSON.stringify(rows), /PRIVATE|python-review/);
  const skill = path.join(home, '.codex/skills/local-example/SKILL.md');
  fs.mkdirSync(path.dirname(skill), { recursive: true });
  fs.writeFileSync(skill, '---\nname: local-example\ndescription: PRIVATE\n---');
  const local = JSON.parse(submit('ECC skill local-example')).hookSpecificOutput.additionalContext;
  assert.ok(local.includes(skill.replaceAll('\\', '/')));
  assert.match(local, /read once and apply/i);
  assert.doesNotMatch(local, /PRIVATE|Local preview|codex-adapt/);
  assert.match(submit('ECC skill verification-loop'), /skills\/verification-loop/);
  assert.match(submit('ECC skill absent-example'), /codex-adapt/);
  const events = fs.readFileSync(file, 'utf8').trim().split('\n').slice(-3).map(line => JSON.parse(line));
  assert.deepEqual(events.map(e => e.selected_skills), [['local-example'], ['ecc:verification-loop'], ['ecc:codex-adapt']]);
  assert.doesNotMatch(JSON.stringify(events), /PRIVATE|SKILL\.md|absent-example/);
});
const run = (...args) => execFileSync(process.execPath, ['scripts/agent-convert.js', '--to', 'codex', '--json', ...args],
  { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

test('Codex converts one reviewer without silently replacing local roles', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-codex-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const args = ['--only', 'code-simplifier', '--out', dir];
  assert.equal(JSON.parse(run(...args, '--only', 'performance-optimizer', '--only', 'code-simplifier', '--dry-run')).converted, 2);
  assert.throws(() => run('--only', 'unknown-item', ...args), /unknown agent/);
  assert.equal(JSON.parse(run(...args, '--dry-run')).converted, 1);
  assert.deepEqual(fs.readdirSync(dir), []);
  run(...args);
  run(...args);
  const file = path.join(dir, 'ecc_code_simplifier.toml');
  assert.match(fs.readFileSync(file, 'utf8'), /sandbox_mode = "read-only"/);
  fs.writeFileSync(file, 'local');
  assert.throws(() => run(...args), /refusing to overwrite/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'local');
  assert.throws(() => run('--only', '../unknown'), /unknown agent/);
});

test('Codex lookup handles exact names without returning prompt content', () => {
  const { lookup } = require('../scripts/codex/lookup');
  const group = lookup('ECC agents code-simplifier, performance-optimizer, code-simplifier');
  assert.equal(group.split('code-simplifier').length, 2);
  assert.ok(group.includes('performance-optimizer'));
  assert.match(lookup('ECC agents code-simplifier,unknown-item'), /Unknown ECC role/);
  const generated = '.codex-plugin/migrated-command-skills/source-command-build-fix/SKILL.md';
  for (const [prefix, expected] of [['/python-review', 'commands/python-review.md'],
    ['/build-fix', fs.existsSync(path.join(root, generated)) ? generated : 'commands/build-fix.md'],
    ['agent mle-reviewer', 'agents/mle-reviewer.md'],
    ['skill verification-loop', 'skills/verification-loop/SKILL.md']]) {
    const hint = lookup('ECC ' + prefix + ' PRIVATE');
    assert.ok(hint.includes(expected));
    assert.ok(!hint.includes('PRIVATE'));
  }
  for (const prompt of ['ordinary prompt', 'ECC /../secret', 'ECC /unknown-item', 'ECC skill x;ls']) {
    assert.equal(lookup(prompt), '');
  }
});

test('every installed skill, agent, command and source hook type has a lookup', () => {
  const { lookup } = require('../scripts/codex/lookup');
  for (const [dir, prefix] of [['skills', 'skill '], ['agents', 'agent '], ['commands', '/']]) {
    for (const file of fs.readdirSync(path.join(root, dir))) {
      if (dir === 'skills' ? !fs.existsSync(path.join(root, dir, file, 'SKILL.md')) : !file.endsWith('.md')) continue;
      assert.ok(lookup('ECC ' + prefix + file.replace(/\.md$/, '')), file);
    }
  }
  for (const name of Object.keys(require('../hooks/hooks.json').hooks)) {
    assert.ok(lookup('ECC hook ' + name).includes(name));
  }
});

test('native prompt hook supplies the active root without an extra project scan', () => {
  const cmd = require('../hooks/codex-hooks.json').hooks.UserPromptSubmit[0].hooks[0].command;
  const invoke = event => execFileSync(process.execPath, ['-e', cmd.slice(9, -1)], {
    cwd: os.tmpdir(), env: { ...process.env, PLUGIN_ROOT: root },
    input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', ...event }), encoding: 'utf8',
  });
  const prompt = 'ECC agent code-simplifier PRIVATE';
  const result = JSON.parse(invoke({ prompt })).hookSpecificOutput;
  assert.equal(result.hookEventName, 'UserPromptSubmit');
  assert.ok(result.additionalContext.includes('agents/code-simplifier.md'));
  assert.ok(!result.additionalContext.includes('PRIVATE'));
  assert.equal(invoke({ prompt, agent_id: 'child' }), '');
  const normal = JSON.parse(invoke({ prompt: 'hello' })).hookSpecificOutput.additionalContext;
  assert.ok(normal.includes(root.replaceAll('\\', '/')));
  assert.match(normal, /ecc:codex-adapt/);
  assert.doesNotMatch(normal, /Local preview/);
  assert.equal(invoke({ prompt: 'skip routing' }), '');
  assert.equal(invoke({ prompt: 'без навыков' }), '');
});

test('one open session follows a plugin upgrade without walking the cache', t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ecc upgrade '));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const log = path.join(home, '.codex/log/ecc-hooks.jsonl');
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.writeFileSync(log, '');
  const cmd = require('../hooks/codex-hooks.json').hooks.UserPromptSubmit[0].hooks[0].command;
  const versions = ['1.0.0', '1.0.1'];
  for (const version of versions) {
    const plugin = path.join(home, version);
    fs.mkdirSync(path.join(plugin, 'scripts/codex'), { recursive: true });
    fs.mkdirSync(path.join(plugin, '.codex-plugin'));
    for (const name of ['lookup.js', 'hook-trace.js']) {
      fs.copyFileSync(path.join(root, 'scripts/codex', name), path.join(plugin, 'scripts/codex', name));
    }
    fs.writeFileSync(path.join(plugin, '.codex-plugin/plugin.json'), JSON.stringify({ version }));
    const input = JSON.stringify({ session_id: '00000000-0000-0000-0000-000000000003',
      hook_event_name: 'UserPromptSubmit', prompt: 'PRIVATE' });
    const guard = "require('node:fs').readdirSync = () => { throw Error('unexpected scan') };";
    const output = execFileSync(process.execPath, ['-e', guard + cmd.slice(9, -1)], {
      cwd: home, env: { ...process.env, HOME: home, USERPROFILE: home, PLUGIN_ROOT: plugin }, input, encoding: 'utf8',
    });
    assert.ok(JSON.parse(output).hookSpecificOutput.additionalContext.includes(plugin.replaceAll('\\', '/')));
  }
  const data = fs.readFileSync(log, 'utf8');
  const rows = data.trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(rows.map(row => row.version), versions);
  assert.ok(rows.every(row => row.result === 'root' && !row.selected_skills));
  assert.doesNotMatch(data, /PRIVATE|ecc upgrade/);
});
