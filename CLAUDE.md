# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Obsidian community plugin that lets users attach inline review comments to selections in markdown notes. Comments are stored inline as a single HTML span:

```html
<span class="mrc-comment" data-comment="The comment text">selected text</span>
```

**`prd.md` is the source of truth** for the file format, parser rules, UI behavior, and acceptance criteria. **`tasks.md` is the implementation plan** broken into phases T0–T9, each tagged with the AC numbers from §11 of the PRD it satisfies. Consult both before designing changes — many decisions (escaping rules, block-boundary list, mutation routing, undo semantics) are deliberate and spelled out there.

## Commands

```bash
npm install
npm run dev        # esbuild watch — writes main.js next to manifest.json
npm run typecheck  # tsc -noEmit -skipLibCheck
npm run build      # typecheck + production esbuild
npm test           # vitest run
npm run test:watch # vitest watch
```

Run a single test file: `npm test -- src/util/escape.test.ts`. Filter by name: `npm test -- -t "preserves already-encoded"`.

Invoke binaries through `npm run …` / `npm test`, **not** `npx` — the user has asked for that explicitly.

## Dev vault wiring

Symlink the repo into a test vault so Obsidian loads the built `main.js`:

```bash
ln -s "$(pwd)" "/path/to/TestVault/.obsidian/plugins/markdown-review-comments"
```

Then toggle the plugin on in Obsidian's Community Plugins settings and reload after rebuilds (or install the *Hot Reload* community plugin).

## Architecture

The codebase is intentionally split between a **pure data layer** (no Obsidian imports, fully unit-testable) and a thin **Obsidian integration layer**. Keep that boundary clean — anything in `src/util/` and `src/parser.ts` should remain framework-free.

### Data layer (pure, tested)

- **`src/util/escape.ts`** — Two distinct escape contexts, both critical and easy to get wrong:
  - `escapeAttr` / `unescapeAttr` for `data-comment` values: escapes `"`, `&`, `<`, `\n`.
  - `escapeInner` / `unescapeInner` for the span's inner text: escapes only `<` and `&`, and **must not double-escape** pre-existing entities like `&amp;`, `&#10;`, `&copy;`. The `ENTITY_AFTER_AMP` regex implements that lookahead. There is a documented asymmetry — see the round-trip note in the tests.
- **`src/parser.ts`** — `findComments(source)` is the lenient hand-written parser per PRD §10.1. It accepts reordered attributes, extra classes, multi-line opening tags, case-insensitive tag/attr names, and tolerates `data-comment-id` plus arbitrary `data-*` extras (returned in `extraAttrs`). It **silently skips** anything malformed (incl. single-quoted values, missing closing tag, empty/whitespace inner). Every `Comment` returned carries both outer (`from`/`to`) and inner (`innerFrom`/`innerTo`) offsets — downstream code relies on both.
- **`src/util/spanOps.ts`** — `buildSpan` always emits the canonical form from PRD §10.2. `replaceComment` round-trips through the parser's `Comment` and preserves `data-comment-id` + extras (normalising any non-canonical hand-written span). `removeComment` keeps the *original* inner source bytes (not the unescaped text) so e.g. `2 &lt; 3` survives a delete unchanged.
- **`src/util/blocks.ts`** — `crossesBlockBoundary` and `isInsideCode` implement PRD §2.4 and §2.3 rule 4. The "markers exactly at from or to don't count" rule is load-bearing: the loop only considers lines whose start is strictly inside `(from, to)`. Block-boundary types covered: blank line, fenced-code delimiter, heading, table separator, callout start, sibling-or-shallower list bullet, blockquote-marker transition, pipe-table transition. `isInsideCode` walks fence delimiters from the document start to determine the start line's state — a fenced selection is rejected even if it spills past the closing fence.
- **`src/util/selection.ts`** — Composes the three checks above into `validateSelection`, returning a discriminated reason (`empty` / `overlap` / `multi-block` / `code`) used by callers to pick the right notice. Overlap uses half-open interval intersection (`lo < c.to && c.from < hi`), which catches partial, fully-contained, and fully-containing per PRD §2.3 rule 2.

### Obsidian integration

- **`src/main.ts`** — Plugin entry. Registers the `add-comment-to-selection` editor command, validates the selection against parsed comments, opens the modal, and applies the insert as a single `editor.transaction` so it lands in the editor's undo history.
- **`src/modal.ts`** — `CommentModal` (text-only for now). The mic button comes in T5.3 (Phase 5). Keyboard: Cmd/Ctrl+Enter saves, Esc cancels with a dirty-check confirm. The dirty check compares against `initialComment ?? ""` so the create flow also gets the confirm.

### Tests

Every pure module has a `*.test.ts` sibling driven by vitest. The block/selection tests use a `pick("text with <<from>>...>>to>>")` helper to keep fixtures readable — copy that pattern when adding cases. Aim to cover both accepting and rejecting fixtures for every rule (mirrors PRD §2.4 wording).

## Conventions

- TypeScript strict null checks are on; modules are ESM (compiled to CJS by esbuild for Obsidian).
- Tabs for indentation (matches Obsidian's official sample-plugin template).
- The `mrc-` prefix is part of the file format — see PRD §2: do not rename `mrc-comment`, `data-comment`, or `data-comment-id` lightly, and never write any of those into source comments as if they were arbitrary names.
- When implementing a new task, look up its T-number in `tasks.md` to confirm the deliverable + dependencies, and cross-reference the listed `AC-N` against PRD §11 to know what passing looks like.
