import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {identifier} from './schema.mjs';
import {loadSettings, requireValue} from './storage.mjs';
import {flush} from './ledger.mjs';
import {currentTurn, finishTurn, prepareTurn, startTurn} from './turns.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
let local = path.join(os.homedir(), '.config', 'the-maestro', 'settings.json');
const unsaved = 'Memory flush did not save this turn.';
const notStarted = 'Memory turn did not start.';

function stdinJson() {
  const text = fs.readFileSync(0, 'utf8');
  requireValue(Buffer.byteLength(text) <= 1048576, 'Input exceeds 1 MiB');
  try { return JSON.parse(text); } catch { throw new Error('Invalid input JSON'); }
}

function main() {
  const settingsPosition = args.indexOf('--settings');
  if (settingsPosition !== -1) {
    requireValue(typeof args[settingsPosition + 1] === 'string', 'Missing settings path');
    local = args[settingsPosition + 1];
    args.splice(settingsPosition, 2);
  }
  requireValue(args.length === 0, 'grok-hook accepts JSON on stdin only');
  const input = stdinJson();
  if (input?.hookEventName === 'user_prompt_submit') {
    if (!identifier(input.sessionId)) {
      console.error(notStarted);
      process.exitCode = 1;
      return;
    }
    startTurn(loadSettings(path.join(root, 'settings.json'), local), input.sessionId, 'grok');
    return;
  }
  const hookName = {pre_compact: 'PreCompact', stop: 'Stop', stop_failure: 'StopFailure'}[input?.hookEventName];
  if (!hookName) {
    console.error('Unsupported hook event');
    process.exitCode = 1;
    return;
  }
  if (!identifier(input.sessionId)) {
    console.error(unsaved);
    process.exitCode = 1;
    return;
  }
  const context = loadSettings(path.join(root, 'settings.json'), local);
  if (hookName === 'PreCompact') {
    compact(context, input.sessionId);
    return;
  }
  const turn = {
    hook_event_name: hookName,
    session_id: input.sessionId,
    stop_hook_active: hookName === 'Stop',
  };
  let outcome = finishTurn(context, turn);
  if (hookName === 'Stop' && outcome.state?.status === 'missing' && !outcome.failure) {
    prepareTurn(context, {
      session_id: input.sessionId,
      turn_id: outcome.state.turn_id,
      topics: [],
      events: [],
      pages: [],
    });
    outcome = finishTurn(context, turn);
  }
  const {state, result, failure} = outcome;
  const incomplete = result?.checkpoints.some((item) => item.errors.length) ?? false;
  if (hookName === 'StopFailure' && state?.status === 'interrupted' && !failure && !incomplete) return;
  if (hookName === 'Stop' && !state && !failure && !incomplete) return;
  if (!(failure || incomplete || !state || state.status !== 'saved')) return;
  console.error(failure ? `Memory flush failed: ${failure}` : unsaved);
  process.exitCode = 1;
}

function compact(context, sessionId) {
  let result;
  try {
    result = flush(context, sessionId);
  } catch (error) {
    console.error(`Memory flush failed: ${error.code ?? error.message}`);
    process.exitCode = 1;
    return;
  }
  const checkpoints = result?.checkpoints ?? [];
  if (checkpoints.some((item) => item.errors.length)) {
    finishTurn(context, {hook_event_name: 'PreCompact', session_id: sessionId});
    console.error(unsaved);
    process.exitCode = 1;
    return;
  }
  const state = currentTurn(context, sessionId);
  const mine = state ? checkpoints.filter((item) => item.turn_id === state.turn_id) : [];
  const saved = mine.length > 0 && mine.every((item) => item.ledger === 'applied' && item.index === 'applied'
    && ['applied', 'not-needed', 'superseded'].includes(item.podium)
    && ['applied', 'not-needed', 'superseded'].includes(item.library));
  if (saved) finishTurn(context, {hook_event_name: 'PreCompact', session_id: sessionId});
}

try {
  main();
} catch (error) {
  console.error(`Memory operation failed: ${error.code ?? error.message}`);
  process.exitCode = 1;
}
