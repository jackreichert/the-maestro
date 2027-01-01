import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import test from 'node:test';
import {readJournal} from '../scripts/ledger.mjs';
import {currentTurn, prepareTurn, startTurn} from '../scripts/turns.mjs';
import {fixture, memoryCli, project} from './helpers.mjs';

const session = '11111111-1111-4111-8111-111111111111';
const privateMarker = 'synthetic-private-grok-marker';

function legacyNote(f, args) {
  return memoryCli(f, 'note', args, undefined, {...process.env, CODEX_THREAD_ID: undefined});
}

function grokHook(f, stdin, env = {}) {
  return spawnSync(process.execPath, [path.join(project, 'scripts/grok-hook.mjs'), '--settings', f.config], {
    input: typeof stdin === 'string' ? stdin : JSON.stringify(stdin),
    encoding: 'utf8',
    env: {...process.env, ...env},
  });
}

function payload(extra = {}) {
  return {
    hookEventName: 'pre_compact',
    sessionId: session,
    cwd: '/tmp/project',
    workspaceRoot: '/tmp/project',
    timestamp: '2026-04-14T12:00:00Z',
    permissionMode: 'default',
    prompt: privateMarker,
    transcript_path: `/tmp/${privateMarker}`,
    lastAssistantMessage: privateMarker,
    ...extra,
  };
}

test('PreCompact flushes the current turn and does not start another', (t) => {
  const f = fixture(t);
  const started = startTurn(f, session);
  prepareTurn(f, {session_id: session});
  const saved = grokHook(f, payload({permissionMode: 'auto'}));
  assert.equal(saved.status, 0, saved.stderr);
  assert.equal(saved.stdout, '');
  assert.equal(saved.stderr, '');
  const state = currentTurn(f, session);
  assert.equal(state.turn_id, started.turn_id);
  assert.equal(state.status, 'saved');
  assert.equal(state.repair_requested, false);
  assert.equal(readJournal(f.ledger).length, 1);
  assert.deepEqual(fs.readdirSync(path.join(f.ledger, 'Turns', session)), ['current.json']);
  assert.doesNotMatch(fs.readFileSync(path.join(f.ledger, 'Turns', session, 'current.json'), 'utf8'), new RegExp(privateMarker));
  const again = grokHook(f, payload());
  assert.equal(again.status, 0, again.stderr);
  assert.equal(again.stdout, '');
  assert.equal(currentTurn(f, session).turn_id, started.turn_id);
  assert.equal(readJournal(f.ledger).length, 1);
});

test('PreCompact with nothing prepared leaves the turn pending', (t) => {
  const f = fixture(t);
  const started = startTurn(f, session);
  const pending = grokHook(f, payload());
  assert.equal(pending.status, 0, pending.stderr);
  assert.equal(pending.stdout, '');
  assert.equal(pending.stderr, '');
  assert.doesNotMatch(pending.stdout + pending.stderr, /repair|prepare|additionalContext|followup_message|decision|user_message/);
  assert.doesNotMatch(pending.stdout + pending.stderr, new RegExp(privateMarker));
  const state = currentTurn(f, session);
  assert.equal(state.turn_id, started.turn_id);
  assert.equal(state.repair_requested, false);
  assert.equal(state.status, 'pending');
  assert.equal(readJournal(f.ledger).length, 0);
});

test('PreCompact does not create a turn when none exists', (t) => {
  const f = fixture(t);
  const result = grokHook(f, payload());
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
  assert.equal(currentTurn(f, session), null);
  assert.equal(readJournal(f.ledger).length, 0);
});

test('other Grok events do not write', (t) => {
  const f = fixture(t);
  for (const hookEventName of ['Stop', 'PreCompact', 'PostCompact', 'UserPromptSubmit']) {
    const result = grokHook(f, payload({hookEventName}));
    assert.equal(result.status, 1, hookEventName);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, 'Unsupported hook event\n');
    assert.doesNotMatch(result.stderr, new RegExp(privateMarker));
  }
  assert.equal(fs.existsSync(path.join(f.ledger, 'Turns')), false);
  assert.equal(readJournal(f.ledger).length, 0);
});

test('a missing or unbound session id fails closed and does not echo stdin', (t) => {
  const f = fixture(t);
  const missing = grokHook(f, payload({sessionId: undefined}), {GROK_SESSION_ID: session});
  assert.equal(missing.status, 1);
  assert.equal(missing.stdout, '');
  assert.doesNotMatch(missing.stderr, new RegExp(privateMarker));
  assert.doesNotMatch(missing.stderr, new RegExp(session));
  const badId = grokHook(f, payload({sessionId: `../${privateMarker}`}));
  assert.equal(badId.status, 1);
  assert.equal(badId.stdout, '');
  assert.doesNotMatch(badId.stdout + badId.stderr, new RegExp(privateMarker));
  const broken = grokHook(f, `{"prompt":"${privateMarker}"`);
  assert.equal(broken.status, 1);
  assert.equal(broken.stdout, '');
  assert.doesNotMatch(broken.stdout + broken.stderr, new RegExp(privateMarker));
  assert.match(broken.stderr, /Invalid input JSON/);
  assert.equal(fs.existsSync(path.join(f.ledger, 'Turns')), false);
  assert.equal(readJournal(f.ledger).length, 0);
});

test('user_prompt_submit starts the turn that pre_compact flushes', (t) => {
  const f = fixture(t);
  const started = grokHook(f, payload({hookEventName: 'user_prompt_submit'}));
  assert.equal(started.status, 0, started.stderr);
  assert.equal(started.stdout, '');
  assert.doesNotMatch(started.stdout + started.stderr, new RegExp(privateMarker));
  const state = currentTurn(f, session);
  assert.equal(state.status, 'pending');
  assert.equal(state.session_id, session);
  assert.doesNotMatch(fs.readFileSync(path.join(f.ledger, 'Turns', session, 'current.json'), 'utf8'), new RegExp(privateMarker));
  prepareTurn(f, {session_id: session});
  const saved = grokHook(f, payload());
  assert.equal(saved.status, 0, saved.stderr);
  assert.equal(saved.stdout, '');
  assert.equal(currentTurn(f, session).turn_id, state.turn_id);
  assert.equal(currentTurn(f, session).status, 'saved');
});

test('user_prompt_submit fails closed without a bound session id', (t) => {
  const f = fixture(t);
  const missing = grokHook(f, payload({hookEventName: 'user_prompt_submit', sessionId: undefined}), {GROK_SESSION_ID: session});
  assert.equal(missing.status, 1);
  assert.equal(missing.stdout, '');
  assert.match(missing.stderr, /Memory turn did not start/);
  assert.doesNotMatch(missing.stdout + missing.stderr, /repair|decision|user_message/);
  assert.doesNotMatch(missing.stdout + missing.stderr, new RegExp(privateMarker));
  assert.doesNotMatch(missing.stderr, new RegExp(session));
  const badId = grokHook(f, payload({hookEventName: 'user_prompt_submit', sessionId: `../${privateMarker}`}));
  assert.equal(badId.status, 1);
  assert.equal(badId.stdout, '');
  assert.doesNotMatch(badId.stdout + badId.stderr, new RegExp(privateMarker));
  assert.equal(fs.existsSync(path.join(f.ledger, 'Turns')), false);
});

function backdate(f, id, started) {
  const file = path.join(f.ledger, 'Turns', id, 'current.json');
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  state.started_at = started;
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`);
}

test('stop closes an empty turn and does not close it twice', (t) => {
  const f = fixture(t);
  const started = startTurn(f, session);
  const saved = grokHook(f, payload({hookEventName: 'stop'}));
  assert.equal(saved.status, 0, saved.stderr);
  assert.equal(saved.stdout, '');
  assert.equal(saved.stderr, '');
  assert.doesNotMatch(saved.stdout + saved.stderr, /repair|prepare|additionalContext|decision|user_message/);
  assert.doesNotMatch(saved.stdout + saved.stderr, new RegExp(privateMarker));
  const state = currentTurn(f, session);
  assert.equal(state.turn_id, started.turn_id);
  assert.equal(state.status, 'saved');
  assert.equal(state.repair_requested, false);
  assert.ok(state.last_checkpoint_at);
  const journal = readJournal(f.ledger);
  assert.equal(journal.length, 1);
  assert.deepEqual(journal[0].payload.events, []);
  const again = grokHook(f, payload({hookEventName: 'stop'}));
  assert.equal(again.status, 0, again.stderr);
  assert.equal(readJournal(f.ledger).length, 1);
  const next = startTurn(f, session);
  assert.equal(next.previous_gaps, state.previous_gaps);
});

test('stop does not create a turn when none exists', (t) => {
  const f = fixture(t);
  const result = grokHook(f, payload({hookEventName: 'stop'}));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
  assert.equal(currentTurn(f, session), null);
  assert.equal(readJournal(f.ledger).length, 0);
});

test('stop keeps a note and does not add an empty envelope', (t) => {
  const f = fixture(t);
  startTurn(f, session, 'grok');
  const noted = legacyNote(f, ['--summary', 'Ship the card', '--kind', 'decision']);
  assert.equal(noted.status, 0, noted.stderr);
  const saved = grokHook(f, payload({hookEventName: 'stop'}));
  assert.equal(saved.status, 0, saved.stderr);
  assert.equal(currentTurn(f, session).status, 'saved');
  const journal = readJournal(f.ledger);
  assert.equal(journal.length, 1);
  assert.equal(journal[0].payload.events.length, 1);
  assert.equal(journal[0].payload.events[0].summary, 'Ship the card');
  assert.equal(journal[0].payload.events[0].kind, 'decision');
});

test('note refuses zero or two recent turns and ignores an old one', (t) => {
  const f = fixture(t);
  const old = '22222222-2222-4222-8222-222222222222';
  startTurn(f, old);
  backdate(f, old, new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString());
  const none = legacyNote(f, ['--summary', 'too late']);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /note found 0 pending turns/);
  assert.equal(readJournal(f.ledger).length, 0);
  startTurn(f, session);
  const other = '33333333-3333-4333-8333-333333333333';
  startTurn(f, other);
  const both = legacyNote(f, ['--summary', 'which turn']);
  assert.equal(both.status, 1);
  assert.match(both.stderr, /note found 2 pending turns/);
  assert.equal(readJournal(f.ledger).length, 0);
});

test('note rejects a secret-shaped summary', (t) => {
  const f = fixture(t);
  startTurn(f, session, 'grok');
  const denied = legacyNote(f, ['--summary', 'password=abcd']);
  assert.equal(denied.status, 1);
  assert.equal(readJournal(f.ledger).length, 0);
});

test('stop_failure leaves the turn interrupted', (t) => {
  const f = fixture(t);
  const started = startTurn(f, session);
  const stopped = grokHook(f, payload({hookEventName: 'stop_failure'}));
  assert.equal(stopped.status, 0, stopped.stderr);
  assert.equal(stopped.stdout, '');
  assert.equal(currentTurn(f, session).turn_id, started.turn_id);
  assert.equal(currentTurn(f, session).status, 'interrupted');
  assert.equal(readJournal(f.ledger).length, 0);
});
