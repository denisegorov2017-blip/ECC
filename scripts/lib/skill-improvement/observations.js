'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

const OBSERVATION_SCHEMA_VERSION = 'ecc.skill-observation.v1';

function resolveProjectRoot(options = {}) {
  return path.resolve(options.projectRoot || options.cwd || process.cwd());
}

function getSkillTelemetryRoot(options = {}) {
  return path.join(resolveProjectRoot(options), '.claude', 'ecc', 'skills');
}

function getSkillObservationsPath(options = {}) {
  return path.join(getSkillTelemetryRoot(options), 'observations.jsonl');
}

function ensureString(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${label} must be a non-empty string`);
  }

  return value.trim();
}

function createObservationId() {
  return `obs-${Date.now()}-${process.pid}-${Math.random().toString(16).slice(2, 8)}`;
}

function createSkillObservation(input) {
  const task = ensureString(input.task, 'task');
  const skillId = ensureString(input.skill && input.skill.id, 'skill.id');
  const skillPath = typeof input.skill.path === 'string' && input.skill.path.trim().length > 0
    ? input.skill.path.trim()
    : null;
  if (typeof input.success !== 'boolean') throw new TypeError('success must be a boolean');
  const success = input.success;
  const error = input.error === null || input.error === undefined ? null : String(input.error);
  const feedback = input.feedback === null || input.feedback === undefined ? null : String(input.feedback);
  const variant = typeof input.variant === 'string' && input.variant.trim().length > 0
    ? input.variant.trim()
    : 'baseline';

  return {
    schemaVersion: OBSERVATION_SCHEMA_VERSION,
    observationId: typeof input.observationId === 'string' && input.observationId.length > 0
      ? input.observationId
      : createObservationId(),
    timestamp: typeof input.timestamp === 'string' && input.timestamp.length > 0
      ? input.timestamp
      : new Date().toISOString(),
    task,
    skill: {
      id: skillId,
      path: skillPath
    },
    outcome: {
      success,
      status: success ? 'success' : 'failure',
      error,
      feedback
    },
    run: {
      variant,
      amendmentId: input.amendmentId || null,
      sessionId: input.sessionId || null,
      source: input.source || 'manual'
    }
  };
}

function appendSkillObservation(observation, options = {}) {
  const outputPath = getSkillObservationsPath(options);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.appendFileSync(outputPath, `${JSON.stringify(observation)}${os.EOL}`, 'utf8');
  return outputPath;
}

function readSkillObservations(options = {}) {
  const observationPath = path.resolve(options.observationsPath || getSkillObservationsPath(options));
  if (!fs.existsSync(observationPath)) {
    return [];
  }

  return fs.readFileSync(observationPath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map(line => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(record => record && record.schemaVersion === OBSERVATION_SCHEMA_VERSION);
}

// A replay must not become extra evidence for health, proposals or evaluation.
// Legacy records without IDs are separate runs, as in the original evaluator.
function uniqueScoredRuns(skillId, records) {
  const seen = new Map();
  return records.filter(record => {
    const key = record?.skill?.id;
    if (typeof key !== 'string' || !key.trim() || (skillId != null && key !== skillId)
        || typeof record?.outcome?.success !== 'boolean') return false;
    const id = record.observationId;
    if (typeof id !== 'string' || !id.trim()) return true;
    if (!seen.has(key)) seen.set(key, new Set());
    const ids = seen.get(key);
    if (ids.has(id)) return false;
    ids.add(id);
    return true;
  });
}

module.exports = {
  uniqueScoredRuns,
  OBSERVATION_SCHEMA_VERSION,
  appendSkillObservation,
  createSkillObservation,
  getSkillObservationsPath,
  getSkillTelemetryRoot,
  readSkillObservations,
  resolveProjectRoot
};
