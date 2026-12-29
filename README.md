# knowledge-base-roadmap-action

GitHub Action that writes a roadmap page for a knowledge base of markdown documents: what can start, what waits for
what, and what waits for something outside.

Each document says in its frontmatter what it waits for. The page is generated from that, so nobody maintains it. The
action only writes the page: the caller checks out the knowledge base, commits and pushes.

[`example/`](example/) is a small knowledge base, and [`example/docs/roadmap.md`](example/docs/roadmap.md) is its page.

## Settings

Everything about the knowledge base comes from its repository. The `roadmap` block of `kb.yaml` names the frontmatter
keys and the stages, as in [`example/kb.yaml`](example/kb.yaml):

| Setting | Description |
| --- | --- |
| `output` | The page, from the repository root |
| `frontmatter` | Frontmatter of the page. Optional |
| `waitsFor` | Key that holds the path of a document this one waits for, or a list of paths. An empty list is allowed |
| `startWhen` | Key that holds a condition outside the knowledge base, as text |
| `stage.key` | Key that holds the stage of a document |
| `stage.running` | Stages in which work is going on |
| `stage.finished` | Stages after which whatever waits for the document can start |
| `stage.closed` | Stages after which nothing more happens in the document although its work is not done |

A run without the block, or without one of the settings that are not optional, fails and names the setting.

The content folder is `content.dir` of `.ok/config.yml`, else `contentRoot` of `kb.yaml`.

A path is relative to the document it stands in, or starts at the content folder with a leading `/`. A path to anything
but a `.md` file in the content folder, a URL included, counts as a document that does not exist. Write what lies
outside as a condition.

## The page

A document with either key is on the page, and so is every document it waits for. The first rule that fits decides
where:

| List | When |
| --- | --- |
| not on the page | Its own stage is finished or closed |
| Running | Its stage is running |
| Fix | It names a document that does not exist, or one whose stage is closed |
| Waiting | A document it waits for is not finished |
| Check | It has a condition. The action does not check it, somebody has to look it up |
| Ready | None of the above |

- What is under Fix also becomes a warning on the run. The run does not fail.
- A document whose frontmatter does not parse is skipped with a warning.
- Two documents that wait for each other are both under Waiting. The diagram shows the loop.
- The same documents give the same page, so there is something to commit only when the roadmap changed.

## Inputs

| Input | Required | Default | Description |
| --- | --- | --- | --- |
| `path` | no | `.` | Checkout of the knowledge base |
| `packages-token` | no | `github.token` | Token used to install dependencies from GitHub Packages |

## Usage

```yaml
name: Roadmap

on:
  push:
    branches: [main]
    paths: ['docs/**', kb.yaml]
  workflow_dispatch:

permissions:
  contents: write
  packages: read

# One push to the knowledge base at a time.
concurrency:
  group: roadmap

jobs:
  roadmap:
    runs-on: ubuntu-latest
    steps:
      # The branch tip, not the commit that started the run.
      - uses: actions/checkout@v7
        with:
          ref: ${{ github.ref_name }}

      - uses: radoslavirha/knowledge-base-roadmap-action@v1

      - name: Commit and push
        run: |
          git add docs/roadmap.md
          git diff --cached --quiet && exit 0
          git config user.name 'github-actions[bot]'
          git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
          git commit -m 'docs: update the roadmap'
          git pull --rebase
          git push
```

A push made with `github.token` starts no workflow. That keeps this one from starting itself, but a workflow that
changes documents with that token does not start it either: add a `workflow_run` trigger for it.

## Packages access

The action runs `npm ci` to install `@radoslavirha/knowledge-base-links` from GitHub Packages, which needs a token even
for a public package. It uses `packages-token`, by default the workflow's `github.token`, so give the job
`packages: read`.

Whether the `github.token` of a repository under another owner can install the package is not verified. If `npm ci`
fails with `401` or `403`, pass a personal access token with `read:packages`:

```yaml
          packages-token: ${{ secrets.PACKAGES_TOKEN }}
```

## Development

`npm ci` needs a token with `read:packages` in `NODE_AUTH_TOKEN`. The checks are `npm run typecheck`, `npm run lint` and
`npm test`. CI also runs the action on `example/` and compares the page with the committed one. Write that page again
after a change to it:

```bash
INPUT_PATH=example node src/index.ts
```

A release is a tag `vX.Y.Z`, and the major tag, such as `v1`, moves to the same commit.
