# .codex-plugin — Codex Native Plugin for ECC

This directory contains the **Codex plugin manifest** for ECC.

To trace native hooks locally, create an empty `~/.codex/log/ecc-hooks.jsonl`.
Remove it to disable tracing. The file resets at 1 MiB. Records contain UTC time,
the last ten hex digits of the session UUID, source, event, outcome, active
plugin version for native prompt hints and the
selected installed skill ID or the adaptation skill ID. Selection alone
does not prove execution.
`quiet` means the handler returned no hint. `unconfirmed` means the bootstrap
ran without a recognizable SessionStart response. No prompt or output is logged.

## Structure

```
.codex-plugin/
└── plugin.json   — Codex plugin manifest (name, version, skills ref, MCP ref)
.mcp.json         — MCP server configurations at plugin root (NOT inside .codex-plugin/)
hooks/codex-hooks.json — Codex-compatible lifecycle hook projection
```

## What This Provides

- **Skills** from `./skills/` — reusable Codex workflows for TDD, security,
  code review, architecture, and more
- **1 default MCP server** — Chrome DevTools; retired connectors remain opt-in
- **Codex lifecycle hooks** — synchronous command hooks on supported events,
  with explicit review and trust in `/hooks`

## Codex adapter branch

The fork's `codex/adapter` branch adds local discovery via UserPromptSubmit.
Use `ECC adapt`, `ECC /project-init` or ask to find or adapt a skill, reviewer
or hook in English or Russian. The hook detects the current folder's stack,
counts local definitions and suggests `ecc:codex-adapt`. Codex
follows that skill to prepare a preview, with no background scan. Existing
project routing handles ordinary tasks. To inspect the same local inventory
directly, run `node scripts/codex/adapt.js <project-directory> [skill-id ...]`
from this plugin root with the runtime dependencies installed. File presence
is discovery evidence only. Verify activation, hook trust and role availability
separately. Installation and external access require appropriate permission.

For an explicit `ECC skill <id>` request, the hook prefers the bundled skill.
If missing, it resolves the exact local name and asks Codex to check that
the skill is active, read it once and apply it immediately. Missing or
incompatible skills use the adaptation workflow. The hook never injects
local skill contents into developer context.

On each eligible UserPromptSubmit the launcher loads the adapter from
`PLUGIN_ROOT`. It supplies the loaded plugin's root and manifest version to
Codex even in an open conversation once the host switches roots. A `root`
outcome records this hint without logging the path or claiming a skill ran.
From a project directory,
`node <active-ecc-root>/scripts/codex/adapt.js --resolve ecc:verification-loop`
resolves names by exact path without scanning caches. Other plugin namespaces
return `session` so Codex uses its own active skill list. A missing ECC entry
returns `adapt` for the compatibility workflow. No installed copy is modified.
Use plain text such as `ECC skill verification-loop`, `ECC /python-review`,
`ECC agents code-simplifier, performance-optimizer` or `ECC hook PreCompact`.
The hook suggests existing references. It never runs a template, publishes
data, writes a transcript or starts agents. Read references relative to
the installed plugin root. Use the existing project roles first.

To prepare additional read-only roles, run from the plugin root with the
runtime dependencies described below. Replace the preview directory with
a new directory outside the plugin cache. Review the TOML before installing
selected files in the project's `.codex/agents/` and start a fresh session.

```bash
node scripts/agent-convert.js --to codex --only code-simplifier --only performance-optimizer --out ../review-preview --dry-run
```

Omit `--dry-run` to write the preview. Without `--only`, all agent definitions
are converted. Existing different files are protected. A role reads its
upstream checklist from the enabled ECC plugin. Its tools and permissions
remain controlled by Codex. Do not install duplicate roles.

| Upstream event | Codex handling |
|---|---|
| SessionStart | Native ECC bootstrap |
| UserPromptSubmit | Active ECC root and explicit reference lookup, project routing stays local |
| PreToolUse, PostToolUse | Use project-specific matchers for affected tools |
| PostToolUseFailure | Only explicit failures delivered through PostToolUse can be observed there |
| PreCompact, SessionEnd | Project-owned handoff and memory safeguards |
| Stop | Project verification checks with no automatic continuation |

Only the first two are global plugin handlers. Review actual project hooks
before relying on the other events. Claude learning, tracking, blocking,
and notification handlers are not imported.

## Installation

Codex 0.146.0 and newer use `plugin add`, not `plugin install`. Add ECC's
repository marketplace, install the native plugin, and verify the registration:

```bash
codex plugin marketplace add affaan-m/ECC
codex plugin add ecc@ecc
codex plugin list --json
```

Both add commands are safe to run again. A repeated marketplace add reports
`alreadyAdded: true`, and a repeated plugin add keeps the same enabled plugin
registration. To fetch a newer marketplace snapshot before applying a new ECC
release, run:

```bash
codex plugin marketplace upgrade ecc
codex plugin add ecc@ecc
```

For local development, the same native journey accepts a checkout path:

```bash
codex plugin marketplace add /absolute/path/to/ECC
codex plugin add ecc@ecc
```

ECC's marketplace entry points at the repository root. Codex copies the selected
plugin source into its cache, so the root source keeps `skills/`, `.mcp.json`,
`hooks/`, hook scripts, and presentation assets together. Parent-relative paths
from a thin plugin directory would escape that cache and produce an installed
registration with missing runtime content.

Restart Codex after installation. You can also open `/plugins` in Codex CLI to
inspect, enable, disable, or remove the plugin. The native Codex plugin does not
use Claude's `user`, `project`, or `local` install scopes: its enabled state is
stored once in the active `CODEX_HOME` (normally `~/.codex`) and applies to
Codex sessions using that home.

## Hooks and reconfiguration

The Codex manifest uses the documented `hooks` field to bundle
`./hooks/codex-hooks.json`. This provider-specific projection keeps the
synchronous `SessionStart` bootstrap verified against Codex 0.146. Claude hook
profiles are not Codex hook profiles: handlers that block tools, use unsupported
events, run asynchronously, or fail Codex's hook protocol stay out of the native
bundle. Codex enables hook support by default, but native plugin installation
does not silently authorize commands. Start a new Codex session, open `/hooks`,
then review and trust the ECC hook definition before enabling it.
Codex records trust against each definition's hash, so changed hooks require
review again. Use `/plugins` for plugin enablement and `/hooks` for hook trust;
these are separate controls.

Once the cached skills are available, invoke `$configure-ecc` inside Codex for
ECC's guided configuration. Installing the plugin again is idempotent and does
not create a second scope or duplicate hook registration.

## Runtime dependencies and Codex 0.164.0 cache checks

Native marketplace installation copies ECC's source; it does not run `npm ci`
for its hook dependencies. If a hook reports a missing runtime package, first
run `codex plugin list --json` with the same `CODEX_HOME` as the affected
session. Find the installed, enabled `ecc@ecc` entry and its version; do not
select a version merely because its directory exists. From an ECC checkout,
check that version explicitly:

```bash
# Replace <installed-version> with the version from Codex's installed entry.
node scripts/codex/check-plugin-cache.js --version '<installed-version>'
```

If the affected session's hook warning identifies the exact ECC plugin root,
prefer `node scripts/codex/check-plugin-cache.js --plugin-dir "/absolute/path/to/active/ecc/cache"`.
Use the same `CODEX_HOME` for the version check (or pass `--codex-home`). The
checker's default comes from the checkout's `package.json`; it does not discover
the active version, and a passing check against an older cache is insufficient.
Confirm the selected root matches the affected session before installing. Do
not use the deprecated sync script to repair the native plugin.

Codex 0.164.0 can reject a plugin after a normal dependency install with
`unsupported plugin entry type ... node_modules/.bin/js-yaml`. npm normally
creates executable symlinks in `.bin`; that Codex version's hook fingerprint
walker accepts only directories and regular files. See
[ECC #3742](https://github.com/affaan-m/ECC/issues/3742) and the
[Codex fingerprint implementation](https://github.com/openai/codex/blob/rust-v0.164.0/codex-rs/hooks/src/engine/plugin_fingerprint.rs).

For an explicitly chosen cache-local dependency install, use npm's
[`--no-bin-links`](https://docs.npmjs.com/cli/v11/commands/npm-ci#bin-links)
option to install the runtime packages without creating executable links:

```bash
# Set this to the active ECC plugin root confirmed above.
ECC_PLUGIN_CACHE="/absolute/path/to/active/ecc/cache"
(
  set -eu
  cd -- "$ECC_PLUGIN_CACHE"
  test -f package.json
  test -f package-lock.json
  npm ci --omit=dev --ignore-scripts --no-audit --no-fund --no-bin-links
  node -e "require('js-yaml'); require('@iarna/toml'); require('ajv'); require('sql.js'); require('zod')"
)
```

The cache root must contain ECC's `package.json` and `package-lock.json`. The
subshell stops on a failed directory change, missing manifest, or failed install
before running any later command, and leaves the caller's directory unchanged.
`npm ci` replaces its dependency tree; this opt-in command is not part of the
default Codex installer. The final command checks Node package resolution, not
Codex hook execution. Executable shortcuts in `node_modules/.bin` are
intentionally unavailable; ECC hooks load these packages through Node.

Restart Codex, review the updated hook definitions in `/hooks`, and verify a
new session's actual hook result. Do not disable fingerprint or trust checks.
This addresses npm-generated executable links, not every possible unsupported
cache entry or the upstream Codex defect. A marketplace refresh can replace
cache-local changes; recheck the active version before applying the command
again.

## Native plugin versus legacy managed sync

The commands above are the native Codex plugin path. The deprecated legacy managed sync
(`bash scripts/sync-ecc-to-codex.sh`) is a separate compatibility
path that merges files into `~/.codex`. It is not a native plugin install and
does not create a marketplace registration. Prefer the native path on current
Codex; use the legacy managed sync only when you intentionally need its copied
configuration layer.

New sync runs record a versioned ownership manifest. Inspect or remove that
layer explicitly with `ecc uninstall --legacy-codex-sync --dry-run`, followed
by `ecc uninstall --legacy-codex-sync`. Cleanup never targets conversation
history or native plugin caches. Older pre-manifest installs are cleaned
conservatively and unverifiable files are retained with warnings.

After install, `codex plugin list` is only a registration check. From an ECC
checkout, set `ECC_PLUGIN_CACHE` to the active root identified above, then run
the cache check to verify that the installed manifest can resolve its referenced
skills, MCP config, and assets:

```bash
node scripts/codex/check-plugin-cache.js --plugin-dir "$ECC_PLUGIN_CACHE"
```

The installed plugin registers under the short slug `ecc` so tool and command names
stay below provider length limits.

## MCP Servers Included

| Server | Purpose |
|---|---|
| `chrome-devtools` | Interactive browser debugging via Chrome DevTools (CDP sessions, performance traces, console/network inspection) |

The former defaults (`github`, `context7`, `exa`, `memory`, `playwright`, `sequential-thinking`) were retired in the June 2026 connector audit — their jobs are covered by skills wrapping CLIs/REST APIs or by harness-native features. They remain available as opt-in entries in `mcp-configs/mcp-servers.json`. See `docs/MCP-CONNECTOR-POLICY.md` for the policy and the per-connector rationale.

## Notes

The Codex adapter accepts an optional project-root `.codex/ecc-user-skills`
list of exact user skill names, one per line. An empty list excludes all
user skills from adapter discovery. It does not change Codex's own skill
inventory. Never update or publish personal skills without separate approval.

For substantive engineering prompts in a protected project vault, the
existing prompt hook asks the main writer to recall relevant lessons,
evaluate results and save only authorized, new, reproducible findings.
The hook itself never stores prompts or writes to the vault. Check the
returned memory ID and evidence before claiming success. Tool-created
lessons remain unreviewed and never grant permissions.

- The `skills/` directory at the repo root is the source of truth for the Codex
  plugin package; do not duplicate skill content inside `.codex-plugin/`.
- ECC is moving to a skills-first workflow surface. Legacy `commands/` remain for
  compatibility on harnesses that still expect slash-entry shims.
- MCP server credentials are inherited from the launching environment (env vars)
- This manifest does **not** override `~/.codex/config.toml` settings
