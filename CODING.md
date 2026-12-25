# Maestro coding card

Read this file before other work. Open [SKILL.md](./SKILL.md) for a branch, a pull request, dispatch, or a resume.

Instruction order, secrets, the work loop, and the reply shape live in `Agents.md`.

## Settings

Read `~/.config/the-maestro/settings.json`. That file wins over the bundle `settings.json`. If `ledger_root` or `vault_root` is null, skip memory.

## When to write memory

Open Ledger, Podium, or [persistence](./reference/persistence.md) only when the user asks to record or resume, or when the turn changes code, a recorded decision, a permission, or a priority. A question and an answer are not a checkpoint.

Grok memory keeps stable preferences. Muninn keeps coding decisions, permissions, and resume state.

If `Podium/README.md` is missing, skip it. Do not create a board. Do not ask for a vault path when the settings file already has roots.

## How to write one event

Pass a one-line summary. The CLI builds the envelope.

```sh
node /Users/rpophessagr/dev-env/skills/the-maestro/scripts/memory.mjs note \
  --settings /Users/rpophessagr/.config/the-maestro/settings.json \
  --summary "one line" --kind decision
```

`--kind` is optional. The default is `checkpoint`. Allowed kinds are `progress`, `decision`, `finding`, `blocker`, `question`, `next`, `correction`, and `checkpoint`.

The command binds the one pending turn started in the last two hours. Zero matches or two matches write nothing.
