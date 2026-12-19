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

// Resolve named skills by exact path. Other plugins are owned by the active Codex session.
function resolveSkills(project, ids, home = require('node:os').homedir()) {
  const policy = path.resolve(project, '.codex/ecc-user-skills');
  const allowed = fs.existsSync(policy)
    ? new Set(file(policy) ? fs.readFileSync(policy, 'utf8').split(/\s+/) : [])
    : null;
  const locations = [
    ['project', path.resolve(project, '.agents/skills')], ['user', path.join(home, '.agents/skills')],
    ['user', path.join(home, '.codex/skills')], ['ecc', path.join(plugin, 'skills')],
  ];
  const resolved = Object.fromEntries([...new Set(ids)].map(id => {
    const parts = id.split(':');
    if (parts.length > 2 || !parts.every(valid)) throw new Error('Invalid skill identifier');
    const name = parts.pop();
    const provider = parts[0];
    if (provider && provider !== 'ecc') return [id, { source: 'session' }];
    const excluded = allowed && !allowed.has(name);
    for (const [source, base] of locations) {
      if (provider && source !== provider) continue;
      if (source === 'user' && excluded) continue;
      const target = path.join(base, name, 'SKILL.md');
      if (file(target)) return [id, { source, path: target }];
    }
    return [id, { source: provider ? 'adapt' : excluded ? 'excluded' : 'scout' }];
  }));
  for (const id of Object.keys(resolved)) {
    if (id.startsWith('ecc:') && resolved[id].path && resolved[id].path === resolved[id.slice(4)]?.path) {
      delete resolved[id];
    }
  }
  return resolved;
}

function plan(project, requested = [], home = require('node:os').homedir()) {
  const root = path.resolve(project);
  if (!dir(root)) throw new Error('Invalid project');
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

  const candidates = new Set();
  // Only resolve installed skill identifiers from guidance, never quote its contents.
  if (file(at('AGENTS.md'))) {
    const guidance = fs.readFileSync(at('AGENTS.md'), 'utf8');
    for (const [, id] of guidance.matchAll(/`((?:ecc:)?[a-z0-9][a-z0-9_-]{0,95})`/g)) {
      candidates.add(id);
    }
  }
  for (const key of stack) {
    for (const suffix of ['testing', 'patterns']) {
      const id = key + '-' + suffix;
      candidates.add('ecc:' + id);
    }
  }
  const matches = resolveSkills(root, [...candidates, ...requested], home);
  const skills = Object.fromEntries(Object.entries(matches)
    .filter(([id, match]) => match.path || requested.includes(id))
    .map(([id, match]) => [id.startsWith('ecc:') && !matches[id.slice(4)] ? id.slice(4) : id, match.source]));
  return { stack: [...stack], settings, skills, reviewers, hooks };
}

if (require.main === module) {
  try {
    const result = process.argv[2] === '--resolve'
      ? resolveSkills(process.cwd(), process.argv.slice(3))
      : plan(process.argv[2] || '.', process.argv.slice(3));
    console.log(JSON.stringify(result, null, 2));
  } catch {
    console.error('Cannot preview project. Check directory, identifiers, agent TOML and hook JSON.');
    process.exitCode = 1;
  }
}
module.exports = { plan, resolveSkills };
