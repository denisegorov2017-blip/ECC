'use strict';

// On-demand local preview only. Never load project code or return its contents.
const fs = require('node:fs');
const path = require('node:path');
const toml = require('@iarna/toml');
const { detectProjectType } = require('../lib/project-detect');
const plugin = path.resolve(__dirname, '../..');
const valid = name => /^[a-z0-9][a-z0-9_-]{0,95}$/.test(name);
const file = p => fs.lstatSync(p, { throwIfNoEntry: false })?.isFile();
const dir = p => fs.lstatSync(p, { throwIfNoEntry: false })?.isDirectory();

function plan(project, requested = [], home = require('node:os').homedir()) {
  const root = path.resolve(project);
  if (!dir(root) || requested.some(name => !valid(name))) throw new Error('Invalid project or identifier');
  const at = name => path.join(root, name);
  const stack = new Set();
  for (const folder of [root, at('frontend'), at('backend')].filter(dir)) {
    const { languages, frameworks } = detectProjectType(folder);
    for (const key of [...languages, ...frameworks]) stack.add(key);
  }

  const settings = {};
  for (const name of ['AGENTS.md', '.codex/config.toml', '.codex/hooks.json']) {
    settings[name] = fs.existsSync(at(name)) ? 'preserve' : 'absent';
  }
  const agents = at('.codex/agents');
  const reviewers = [];
  if (dir(agents)) for (const name of fs.readdirSync(agents).sort()) {
    const target = path.join(agents, name);
    if (!name.endsWith('.toml') || !file(target)) continue;
    const role = toml.parse(fs.readFileSync(target, 'utf8'));
    if (role.sandbox_mode === 'read-only' && typeof role.name === 'string' && valid(role.name)
        && role.description && role.developer_instructions) reviewers.push(role.name);
  }

  const native = require('../../hooks/codex-hooks.json').hooks;
  const config = at('.codex/hooks.json');
  const local = file(config) ? JSON.parse(fs.readFileSync(config, 'utf8')).hooks : {};
  const hooks = {};
  for (const event of new Set([...Object.keys(require('../../hooks/hooks.metadata.json').entries),
    'SubagentStart', 'SubagentStop'])) {
    const sources = [];
    if (native[event]?.length) sources.push('plugin');
    if (Array.isArray(local[event]) && local[event].some(group => group?.hooks?.length)) sources.push('project');
    hooks[event] = sources.join('+') || (event === 'PostToolUseFailure' ? 'inspect PostToolUse errors' : 'optional');
  }

  const locations = [
    ['project', at('.agents/skills')], ['user', path.join(home, '.agents/skills')],
    ['user', path.join(home, '.codex/skills')], ['ecc', path.join(plugin, 'skills')],
  ];
  const candidates = new Set(requested);
  // Only resolve installed skill identifiers from guidance, never quote its contents.
  if (file(at('AGENTS.md'))) {
    const guidance = fs.readFileSync(at('AGENTS.md'), 'utf8');
    for (const [, id] of guidance.matchAll(/`(?:ecc:)?([a-z0-9][a-z0-9_-]{0,95})`/g)) {
      if (locations.some(([, base]) => file(path.join(base, id, 'SKILL.md')))) candidates.add(id);
    }
  }
  for (const key of stack) {
    for (const suffix of ['testing', 'patterns']) {
      const id = key + '-' + suffix;
      if (file(path.join(plugin, 'skills', id, 'SKILL.md'))) candidates.add(id);
    }
  }
  const skills = Object.fromEntries([...candidates].map(id => {
    const found = locations.find(([, base]) => file(path.join(base, id, 'SKILL.md')));
    return [id, found?.[0] || 'scout'];
  }));
  return { stack: [...stack], settings, skills, reviewers, hooks };
}

if (require.main === module) {
  try {
    console.log(JSON.stringify(plan(process.argv[2] || '.', process.argv.slice(3)), null, 2));
  } catch {
    console.error('Cannot preview project. Check directory, identifiers, agent TOML and hook JSON.');
    process.exitCode = 1;
  }
}
module.exports = { plan };
