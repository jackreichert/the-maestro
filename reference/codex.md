# Codex adapter

Start with the [coding card](../CODING.md) from the active AGENTS.md. Resolve commands from the installed bundle without changing the project's working directory. Use native tools, permissions, task notifications and review restrictions. Do not install hooks or start a second scheduler.

## Save without hooks

Use the host's session ID. The note command reads CODEX_THREAD_ID when present. Otherwise pass the known ID with `--session`. A mismatch fails. If neither is available, report the unsaved checkpoint. Never infer identity from a folder or from other sessions.

Use the supplied turn ID when tracked. Otherwise allocate one local UUID per user turn on the first write. Keep it for every retry and delta, including across compaction. Run the first line only once and retain its result in working context. Separate shells need the same value restored.

```sh
turn=$(node -p 'require("node:crypto").randomUUID()')
node "$MAESTRO/scripts/memory.mjs" note --harness codex --turn "$turn" --kind decision --summary "Use the shared Library paths"
```

Set MAESTRO to the absolute bundle directory. Replace the example with the actual outcome. Use [prepare and flush](./persistence.md#prepare-during-the-turn) with the same session and turn for pages, named topics or related events. Verify the matching receipt and read back page changes. An untracked save proves only that delta. No hook runs at compaction or exit in this integration.

## Resume and dispatch

Recover the relevant topic and inspect the current ticket and affected files. If a write was interrupted, check the original session's receipts before replaying the same request. Never start a new turn to retry a saved delta. Use the [delegation tree](./delegation.md) only when authorized. Keep one writer for shared pages. If notifications are unavailable, use the host's wait mechanism and verify results before handoff.
