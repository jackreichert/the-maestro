# PR writing and lifecycle

Load when writing a PR title/description or reconciling merges. For preparation, open-PR checks, feedback, conflicts and readiness, read [PR preparation](../pr-preparation/SKILL.md). Follow [Maestro's branch flow and size budget](../SKILL.md) and repo templates.

## Write for the reviewer

- Review the complete diff against the intended base, not just the latest commit. Describe the actual change and user-visible outcome, not the work session. Separate implemented behavior, proposals and unverified claims.
- Title: concise, specific outcome in the repo's convention; include the ticket key when required. Avoid vague titles such as "updates" or "fixes".
- Body: use the order below, adapting to repo templates. Keep acceptance criteria distinct from verified results; never imply unrun checks passed. Omit optional details that add no review value.

```markdown
## What this does

A few sentences on what this does.

A Mermaid diagram goes here when the diagram rule says to include one.

## What done looks like

What done looks like.

## How to test

How to test.

## How to review

- [Name the change](redline link to those lines) — what that change does.

Closer look: the risk, the deliberate omission, or the check the diff does not show. Omit this when there is nothing further.
```

- A newcomer fills in [the pull request template](../.github/PULL_REQUEST_TEMPLATE.md).

**Diagram.** Add a Mermaid diagram when the reviewer would otherwise have to reconstruct a flow, a boundary, a state, or a sequence. Put it in What this does, after the sentences. One small diagram. Omit it when the change is a sentence, a rename, or a list the prose already states. Do not redraw a short list as boxes. No secrets and no local paths. GitHub renders a `mermaid` fence.

**How to review.** This section is the review path. List the important changes in the order a reviewer should read them. Each item is one change. The link text names the change. The link opens those lines on the pull request redline, the Files changed view. The sentence after the link says what that change does. Then, only when needed, a closer look: the risk, a deliberate omission, or a check the diff does not show.

Do not walk every file. A mechanical set can be one item when one link still lands on the pattern. Do not link only the Files changed tab.

Build each link after the pull request number exists. If you write the body first, publish the draft, then set the body. When the lines move, update the links in the same edit.

The redline URL is `https://github.com/<owner>/<repo>/pull/<number>/files#diff-<hash><anchor>`.

- `<hash>` is the lowercase hex SHA-256 of the repo-relative path, as the diff shows it. Forward slashes. No leading slash. No newline. `printf '%s' 'skills/review.md' | shasum -a 256`. The Files changed page uses that digest as `diff-<hash>`.
- `<anchor>` is `R<n>` for a line in the new file and `L<n>` for a line in the old file. `<n>` is that file's line number, from the hunk. A range is `R<start>-R<end>` or `L<start>-L<end>`. Use `L` when the change is only a deletion.
- Compute the hash and the line numbers. Do not invent either one. A link that still contains a placeholder is not done.

A `/files` URL remains the Files changed view. A newer view may redirect it to `/changes`. Keep the `#diff-` anchor.

- PR bodies, comments and replies use the author's voice: "I", not "we"; preserve quotes and claim only work done. The diagram rule decides the diagram. Leave counts to GitHub. How to review covers the important changes. Do not narrate the other files. Avoid stale tallies, pasted logs, and boilerplate.
- No private vault/bead IDs, local paths, sensitive data or AI attribution. Inspect the final title/body before publication and read back the draft afterward. How to review links are part of that read-back.

## Publication

- Keep commits coherent and passing: Conventional Commits, imperative subjects under about 72 characters, non-obvious rationale in the body. Put preparatory refactors first, tests with behavior, mechanical changes separately labeled "no behaviour change". Separate necessary blocking fixes first and explain them in the PR; ticket unrelated findings. Prefer roughly a screen of substantive change, not arbitrary splits; propose slicing tangled history only within Git permissions.
- Draft PRs only, with authorized publication. Confirm repository, base/head and existing PRs before creating one; don't duplicate an existing draft. Prefer `gh` for GitHub operations; creating a PR never grants merge/promotion permission.
- Follow [PR preparation](../pr-preparation/SKILL.md) before publishing or claiming readiness; unresolved feedback or conflicts block merge readiness.

## Dependencies and merge reconciliation

- Link develop/staging twins and stacks; confirm each base and merge order. Same-feature staging promotion waits for develop-platform validation. Never equate a merged twin with completion of the other; recheck ancestry/head changes before acting.
- Once a merge is observed, verify merged SHA/target and reconcile related PRs, tickets, Podium, and ledger. Record testing/deployment evidence separately; merge is not deployment. Tracker writes need approval; cleanup follows [Retro](../retro/SKILL.md), never automatic deletion.

No PR poller or automated readiness tool is supplied; the preparation skill directs the agent's checks.
