'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

module.exports = function trace(event, result, adapting = false, version) {
  try {
    if (event?.agent_id || !['SessionStart', 'UserPromptSubmit'].includes(event?.hook_event_name)) return;
    const id = event.session_id;
    if (typeof id !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return;
    const file = path.join(os.homedir(), '.codex', 'log', 'ecc-hooks.jsonl');
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.nlink !== 1) return;
    const row = { utc: new Date().toISOString(), session: id.slice(-10),
      source: 'ecc', event: event.hook_event_name, result };
    if (version) row.version = version;
    if (adapting) row.selected_skills = ['ecc:codex-adapt'];
    fs.writeFileSync(file, JSON.stringify(row) + '\n', { flag: stat.size >= 1048576 ? 'w' : 'a' });
  } catch { /* Optional diagnostics must never affect hook output. */ }
};
