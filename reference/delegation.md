# Delegation

First check the host's actual permissions, available agent slots, model controls, context sharing and notification support. If delegation is disallowed or adds no independent value, stay in-thread. Treat fast and deep as task descriptions. Use an authorized available default when appropriate. Never assume a model override or create a second scheduler. Bound concurrent work to free slots and independent resources. Pass verified findings and open questions to avoid repeat searches. Keep one owner for each write and the final integration.

This tree is the complexity audit. Walk top to bottom when Choose picks what to delegate. First match wins. No timer. Reassess when scope changes. If no suitable agent is available, stay in-thread.

1. **Stay in-thread.** Orchestration, judgment, a short answer, a small task, a continuous trace, tightly coupled edits, or an unresolved user decision.
2. **Read-only scout.** Search, including prior art across a repo, shared packages, or siblings. Return candidates, sources, contracts, differences, and search scope. "Not found" is not proof of absence.
3. **Configured deep agent.** Difficult debugging, architecture, or high-risk review.
4. **Configured fast agent.** Implementation, bounded research, or test triage, when the work is substantial and self-contained and gains from a separate context, independent judgment, or parallel progress.
5. **Long checks.** Tests and builds run in the background. Do not wait.

Anything else stays in-thread. Do not stay in-thread only because the parent could do the work.

Follow the user's model preferences. If a fast task grows past its brief, escalate with findings.

Writers still follow Prevent conflicts: independent tasks only, one writer per checkout, separate worktrees or sequenced edits.
