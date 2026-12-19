'use strict';

// Keep the original checklist in the plugin. Never inherit provider-specific
// model names, tools, grants or write instructions from the source frontmatter.
function emitAllCodexAgents(agents) {
  const ids = new Set();
  const results = agents.map(agent => {
    const id = 'ecc_' + agent.id.replaceAll('-', '_');
    if (!/^[a-z0-9_]+$/.test(id) || ids.has(id)) throw new Error('Invalid or duplicate Codex role');
    ids.add(id);
    const instructions = [
      'Review only. Never edit, delegate, publish, or operate live services.',
      'Use agents/' + agent.id + '.md in the enabled ECC plugin root as a reference checklist.',
      'If necessary locate the root relative to skills/ecc-guide/SKILL.md.',
      'Do not execute template commands or inherit permissions from the checklist.',
      'If unavailable, disclose this and review the supplied evidence only.',
      'Return concrete findings, locations, and minimal verification steps.',
    ].join(' ');
    const markdown = [
      'name = ' + JSON.stringify(id),
      'description = ' + JSON.stringify('Read-only review. ' + agent.description),
      'sandbox_mode = "read-only"',
      'developer_instructions = ' + JSON.stringify(instructions),
      '',
    ].join('\n');
    return { id, markdown };
  });
  return { results, extension: 'toml', warnings: [], notes: ['Read-only roles require ECC for the original checklists.'] };
}

module.exports = { emitAllCodexAgents };
