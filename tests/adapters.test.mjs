import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import test from 'node:test';
import {readJournal} from '../scripts/ledger.mjs';
import {currentTurn, startTurn} from '../scripts/turns.mjs';
import {cliPath, fixture, memoryCli, project} from './helpers.mjs';

function codex(f, thread, ...args) {
  return spawnSync(process.execPath, [cliPath, 'note', '--settings', f.config,
    '--harness', 'codex', '--summary', 'Keep the change', ...args], {
    encoding: 'utf8', env: {...process.env, CODEX_THREAD_ID: thread},
  });
}

test('hookless Codex retries after a restart without borrowing a pending session', t => {
  const f = fixture(t);
  startTurn(f, 'other');
  for (const thread of ['one', 'one', 'two']) {
    const result = codex(f, thread, '--turn', 'first');
    assert.equal(result.status, 0, result.stderr);
    const receipt = JSON.parse(result.stdout);
    assert.equal(receipt.session_id, thread);
    assert.equal(receipt.checkpoints.length, 1);
    assert.equal(receipt.checkpoints[0].index, 'applied');
  }
  assert.equal(currentTurn(f, 'other').status, 'pending');
  assert.equal(currentTurn(f, 'one'), null);
  const rows = readJournal(f.ledger);
  assert.deepEqual(rows.map(row => row.payload.session_id), ['one', 'two']);
  assert.deepEqual(rows[0].payload.events[0].sources, ['codex-note']);
  assert.equal(rows[0].payload.events[0].topic_id, 'codex-notes');
  assert.equal(codex(f, 'one', '--turn', 'second').status, 0);
  assert.equal(readJournal(f.ledger).length, 3);
});

test('missing, conflicting, malformed or stale identities cannot redirect notes', t => {
  const f = fixture(t);
  startTurn(f, 'tracked');
  for (const args of [[], ['--turn', 'old'], ['--turn', '../other'],
    ['--turn', 'old', '--session', 'another'], ['--turn', 'x', '--turn', 'y']]) {
    assert.equal(codex(f, 'tracked', ...args).status, 1);
  }
  assert.equal(codex(f, '', '--turn', 'x').status, 1);
  assert.equal(memoryCli(f, 'note', ['--summary', 'Unbound']).status, 1);
  assert.equal(readJournal(f.ledger).length, 0);
});

for (const harness of ['claude', 'cursor', 'grok']) {
  test(harness + ' notes survive compaction and reject stale retries', t => {
    const f = fixture(t);
    const session = 'session-' + harness;
    const hook = (phase) => {
      if (harness === 'claude') return memoryCli(f, 'hook', [], {
        session_id: session, hook_event_name: phase === 'start' ? 'UserPromptSubmit' : 'PreCompact',
      });
      const input = harness === 'cursor'
        ? {conversation_id: session, hook_event_name: phase === 'start' ? 'beforeSubmitPrompt' : 'preCompact'}
        : {sessionId: session, hookEventName: phase === 'start' ? 'user_prompt_submit' : 'pre_compact'};
      return spawnSync(process.execPath, [path.join(project, 'scripts', harness + '-hook.mjs'),
        '--settings', f.config], {input: JSON.stringify(input), encoding: 'utf8'});
    };
    assert.equal(hook('start').status, 0);
    const turn = currentTurn(f, session).turn_id;
    const note = () => memoryCli(f, 'note', ['--summary', 'Keep this', '--harness', harness,
      '--session', session, '--turn', turn]);
    const result = note();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(hook('compact').status, 0);
    assert.equal(note().status, 0);
    assert.equal(currentTurn(f, session).status, 'saved');
    assert.equal(hook('start').status, 0);
    assert.equal(note().status, 1);
    const rows = readJournal(f.ledger);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].payload.events[0].topic_id, harness + '-notes');
  });
}

test('ticket and plan pages survive a repeated session flush without migration', t => {
  const f = fixture(t);
  const legacy = path.join(f.vault, 'Plans');
  fs.mkdirSync(legacy);
  fs.writeFileSync(path.join(legacy, 'old.md'), 'Keep');
  const pages = ['Tickets/demo-001', 'Plans/demo'].map(name => ({
    surface: 'library', verified: true, path: 'Projects/demo/Knowledge/' + name + '.md',
    expected_sha256: null, changes: [{before: '', after: '# ' + name}],
  }));
  const prepared = memoryCli(f, 'prepare', [], {session_id: 'demo', turn_id: 'one', pages});
  assert.equal(prepared.status, 0, prepared.stderr);
  for (let i = 0; i < 2; i++) {
    const result = memoryCli(f, 'flush', ['demo']);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).checkpoints[0].library, 'applied');
  }
  for (const page of pages) assert.equal(fs.readFileSync(path.join(f.vault, page.path), 'utf8'), page.changes[0].after);
  assert.equal(fs.readFileSync(path.join(legacy, 'old.md'), 'utf8'), 'Keep');
});

test('a Codex process cannot silently write a legacy Grok note', t => {
  const f = fixture(t);
  startTurn(f, 'grok-window', 'grok');
  const result = memoryCli(f, 'note', ['--summary', 'Wrong host'], undefined,
    {...process.env, CODEX_THREAD_ID: 'codex-window'});
  assert.equal(result.status, 1);
  assert.equal(readJournal(f.ledger).length, 0);
});

test('manual notes retry after failed flush and keep separate decisions in one turn', t => {
  const f = fixture(t);
  const note = summary => memoryCli(f, 'note', ['--harness', 'manual', '--session', 'local',
    '--turn', 'first', '--kind', 'decision', '--summary', summary]);
  const lock = path.join(f.vault, '.writer.lock');
  fs.mkdirSync(lock);
  assert.equal(note('First').status, 1);
  assert.equal(readJournal(f.ledger).length, 0);
  fs.rmdirSync(lock);
  assert.equal(note('First').status, 0);
  assert.equal(note('Second').status, 0);
  assert.deepEqual(readJournal(f.ledger).map(row => row.payload.events[0].summary), ['First', 'Second']);
});

test('concurrent hosts can retry lock contention without cross-writing', async t => {
  const f = fixture(t);
  const hosts = ['alpha', 'beta'];
  const run = thread => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cliPath, 'note', '--settings', f.config,
      '--turn', 'same-turn', '--summary', thread], {env: {...process.env, CODEX_THREAD_ID: thread}});
    let error = '';
    child.stderr.on('data', data => { error += data; });
    child.once('error', reject);
    child.once('close', code => resolve({code, error, thread}));
  });
  const results = await Promise.all(hosts.map(run));
  for (const result of results) {
    if (result.code === 0) continue;
    assert.match(result.error, /writer lock held/i);
    const retry = await run(result.thread);
    assert.equal(retry.code, 0, retry.error);
  }
  const rows = readJournal(f.ledger);
  assert.deepEqual(rows.map(row => row.payload.session_id).sort(), hosts);
  for (const {payload} of rows) assert.equal(payload.events[0].summary, payload.session_id);
});

test('portable startup card stays small and its lazy skill routes resolve after relocation', t => {
  const f = fixture(t);
  const card = fs.readFileSync(path.join(project, 'CODING.md'), 'utf8');
  assert.ok(Buffer.byteLength(card) <= 2400);
  assert.doesNotMatch(card, /\/Users\/|\/home\//);
  const links = [...card.matchAll(/\]\(\.\/([^)#]+)(?:#[^)]+)?\)/g)].map(match => match[1]);
  for (const route of ['SKILL.md', 'settings.json', 'mithril/SKILL.md', 'library/SKILL.md',
    'planning/SKILL.md', 'xenophon/SKILL.md', 'reference/codex.md']) assert.ok(links.includes(route));
  for (const link of links) {
    const target = path.join(f.temp, 'new home', link);
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.copyFileSync(path.join(project, link), target);
    assert.ok(fs.statSync(target).size > 0);
  }
});
