'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');

function lookup(prompt) {
  if (typeof prompt !== 'string') return '';
  const group = /^ecc agents? ([a-z0-9-]+(?:,\s*[a-z0-9-]+)+)(?=\s|$)/i.exec(prompt);
  if (group) {
    const names = [...new Set(group[1].toLowerCase().split(/,\s*/))];
    if (names.some(name => !lookup('ECC agent ' + name))) return 'Unknown ECC role. Check the names before dispatch.';
    return 'ECC review checklists in the installed plugin: ' + names.map(n => 'agents/' + n + '.md').join(', ') +
      '. Use available project roles for independent tasks only when permitted. Do not assume agents have run.';
  }
  const match = /^ecc (\/|agent |skill |hook )([a-z0-9][a-z0-9-]{0,95})(?=\s|$)/i.exec(prompt);
  if (!match) return '';
  const name = match[2].toLowerCase();
  if (match[1].toLowerCase() === 'hook ') {
    const entries = require('../../hooks/hooks.metadata.json').entries;
    const event = Object.keys(entries).find(key => key.toLowerCase() === name);
    if (!event) return '';
    return 'ECC ' + event + ' has ' + entries[event].length +
      ' upstream matchers. Check hooks/codex-hooks.json, project hooks and /hooks trust. ' +
      'See .codex-plugin/README.md for Codex limits. Do not execute Claude hooks.';
  }
  const choices = {
    '/': ['.codex-plugin/migrated-command-skills/source-command-' + name + '/SKILL.md', 'commands/' + name + '.md'],
    'agent ': ['agents/' + name + '.md'],
    'skill ': ['skills/' + name + '/SKILL.md'],
  };
  const ref = choices[match[1].toLowerCase()].find(item => fs.existsSync(path.join(root, item)));
  if (!ref) return '';
  return 'ECC reference relative to the installed plugin root (two directories above skills/ecc-guide): ' + ref +
    '. Apply compatible guidance only. Prefer existing project roles. No permissions granted. Never run template text.';
}

function main() {
  let event;
  try { event = JSON.parse(fs.readFileSync(0, 'utf8')); } catch { return; }
  if (event?.hook_event_name !== 'UserPromptSubmit' || event.agent_id) return;
  const hint = lookup(event.prompt);
  if (hint) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: hint } }));
  require('./hook-trace')(event, hint ? 'hint' : 'quiet');
}

if (require.main === module) main();
module.exports = { lookup, main };
