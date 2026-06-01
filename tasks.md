# Implementation Tasks — Markdown Review Comments

Ordered so each phase produces something runnable. Each task lists its **deliverable**, **deps** (preceding task IDs), and any **notes** worth remembering at coding time. Acceptance criteria numbers (`AC-N`) reference `prd.md` §11.

---

## Phase 0 — Project scaffolding

### T0.1 — Initialize repo and Obsidian plugin skeleton
- **Deliverable:** `manifest.json`, `package.json`, `tsconfig.json`, `esbuild.config.mjs`, `.gitignore`, `versions.json`, empty `styles.css`, empty `src/main.ts` that registers a no-op plugin and prints to console on load.
- **Deps:** none.
- **Notes:** Use Obsidian's official sample-plugin template as the base. Set `isDesktopOnly: true`. Plugin id `markdown-review-comments`. Add `npm run dev` script (esbuild watch) and document the symlink-to-vault dev workflow in `README.md`.

### T0.2 — Local dev vault wiring
- **Deliverable:** A dev script or documented one-liner that symlinks the build output into a test vault's `.obsidian/plugins/markdown-review-comments/`. Confirm hot-reload works (Obsidian's "Reload app without saving").
- **Deps:** T0.1.

---

## Phase 1 — Core data layer (no UI)

### T1.1 — Encoding helpers
- **Deliverable:** `src/util/escape.ts` exporting:
  - `escapeAttr(s)` / `unescapeAttr(s)` — for the `data-comment` attribute value. Escapes `"`, `&`, `<`, `\n` → `&quot;`, `&amp;`, `&lt;`, `&#10;`.
  - `escapeInner(s)` / `unescapeInner(s)` — for the selected text written into the span. Escapes **only** `<` → `&lt;` and `&` → `&amp;`. Detects already-encoded entities (`&amp;`, `&lt;`, `&#nnn;`, `&name;`) and leaves them untouched (no double-escape).
- **Deps:** T0.1.
- **Notes:** Required for AC-3, AC-4, AC-5. Pure functions — write round-trip unit tests now. Per PRD §2.1, *markdown-significant characters and `>`, `"`, `'` are written verbatim by `escapeInner`.*

### T1.2 — Comment parser (lenient)
- **Deliverable:** `src/parser.ts` exporting `findComments(source: string): Comment[]` where `Comment = { from, to, innerFrom, innerTo, text, comment, id?, extraAttrs: Record<string,string> }`. Implements the acceptance rules in PRD §10.1: class-list contains `mrc-comment`, double-quoted attr values, any attribute order, whitespace/newlines in opening tag, case-insensitive tag/attr names. Skips malformed spans without throwing. Treats empty/whitespace-only inner text as malformed (so it's eligible for stripping per PRD §7).
- **Deps:** T1.1.
- **Notes:** Required for AC-22, AC-23. Don't try to handle single-quoted attribute values (out of scope). Build a small fixture file of pathological inputs (extra classes, multi-line opening tags, extra `data-*` attrs, malformed) and run the parser against it.

### T1.3 — Span emit / edit / delete helpers
- **Deliverable:** `src/util/spanOps.ts`:
  - `buildSpan(selectedText, commentText, opts?: {id?: string, extraAttrs?: Record<string,string>}): string` — emits the canonical form per PRD §10.2. Uses `escapeInner` on selected text and `escapeAttr` on comment text.
  - `replaceComment(source, target: Comment, newCommentText: string): string` — rewrites to canonical form, preserves `data-comment-id` and other `extraAttrs` (AC-15).
  - `removeComment(source, target: Comment): string` — leaves inner text in place.
- **Deps:** T1.1, T1.2.

### T1.4 — Block-boundary detection
- **Deliverable:** `src/util/blocks.ts` exporting `crossesBlockBoundary(source: string, from: number, to: number): boolean` implementing the rules in PRD §2.4: blank line, fenced-code delimiter, heading start, table separator / pipe-table transition, callout start, new list-item bullet at ≤ start-line indent, blockquote-marker transition.
- **Deps:** T0.1.
- **Notes:** Required for AC-6, AC-10. Write a table-driven test with one fixture per boundary type *and* one accepting fixture per "single-block" case (text inside one list item, one blockquote line, one table cell, one callout body).

### T1.5 — Code-context detection
- **Deliverable:** `src/util/blocks.ts` also exports `isInsideCode(source: string, from: number, to: number): 'fenced' | 'inline' | null`. Scans for the most recent unbalanced fenced-code delimiter before `from`; if found and not closed before `from`, returns `'fenced'`. For inline code, counts backticks on the line up to `from` and to `to`.
- **Deps:** T1.4.
- **Notes:** Required for AC-8, AC-9.

### T1.6 — Selection validation
- **Deliverable:** `src/util/selection.ts` with `validateSelection(source, from, to, existingComments): { ok: true } | { ok: false, reason: 'empty' | 'overlap' | 'multi-block' | 'code' }`. Overlap rule per PRD §2.3 rule 2 — rejects *any* intersection, including fully contained or fully containing.
- **Deps:** T1.2, T1.4, T1.5.
- **Notes:** Required for AC-6, AC-7, AC-8, AC-9, AC-10.

---

## Phase 2 — Minimal create/delete flow (no dictation, no panel yet)

### T2.1 — Comment modal (text-only)
- **Deliverable:** `src/modal.ts` exporting `CommentModal` extending Obsidian's `Modal`. Constructor takes `{ selectedText, initialComment? }` and a `onSubmit(commentText)` callback. Layout per PRD §4.2 minus the mic button. Keyboard: Cmd/Ctrl+Enter saves, Esc cancels (with confirm if dirty), Tab cycles.
- **Deps:** T0.1.

### T2.2 — `Add comment to selection` command
- **Deliverable:** Command registered in `main.ts`. Reads current editor selection, runs `findComments` on the active doc, validates via T1.6 against the parsed comments; on failure shows the appropriate notice (see PRD §2.3); on success opens `CommentModal`; on submit replaces selection with `buildSpan(...)` and moves cursor after the inserted `</span>`.
- **Deps:** T1.3, T1.6, T2.1.
- **Notes:** AC-1, AC-2, AC-6, AC-7, AC-8, AC-9, AC-10. Use a single `editor.transaction` so the insert is atomic and undoable.

### T2.3 — Smoke test in dev vault
- **Deliverable:** Manually verify:
  - Save → reload → comment persists with content intact.
  - Comment body with `"`, `&`, `<`, newline round-trips (AC-3).
  - Selection containing `<`, `>`, `&` round-trips (AC-4).
  - Selection containing `**bold**`, `[link](url)`, `[[wikilink]]`, `` `code` `` renders identically before/after wrapping (AC-5).
  - Selections in fenced code, inline code, across two paragraphs, and overlapping an existing comment are all rejected (AC-6, AC-7, AC-8, AC-9).
- **Deps:** T2.2.

---

## Phase 3 — Side panel + edit/delete

### T3.1 — Side panel `ItemView`
- **Deliverable:** `src/panel/view.ts` with view type `mrc-comments-panel`. Empty state shows *"Open a markdown file to view its comments."* when no markdown file is active (AC-14), and *"No comments in this note."* when a markdown file is active but has none. Header shows count. Updates on `active-leaf-change` and `modify` events for the active file.
- **Deps:** T1.2.

### T3.2 — `Toggle comments side panel` command + ribbon icon (optional)
- **Deliverable:** Command registered; opens or focuses the panel in the right sidebar.
- **Deps:** T3.1.

### T3.3 — Comment card rendering
- **Deliverable:** `src/panel/card.ts` rendering a single comment per PRD §4.5 (quoted preview, comment body, edit/delete icons). Document-order list. Click on card body triggers the navigation logic in T3.4.
- **Deps:** T3.1.
- **Notes:** AC-11.

### T3.4 — Click-to-scroll with view-state fallbacks
- **Deliverable:** `navigateToComment(file, comment)` helper that:
  1. If a markdown editor view of `file` is the active view → scroll/select the span in place, flash highlight.
  2. Else if the file is open in another tab → focus that tab, then scroll/flash.
  3. Else open the file in a new tab (live preview), then scroll/flash.
  4. If the active view is reading mode → scroll within reading mode, no view switch.
- **Deps:** T3.3, plus a `flashRange(view, from, to)` helper (CSS class added then removed after ~600ms).
- **Notes:** AC-13.

### T3.5 — Edit flow from card
- **Deliverable:** Edit icon opens `CommentModal` pre-filled; submit calls `replaceComment` (T1.3) and writes back via the vault API (`vault.modify`), so it works even if no editor view is open. Any open view of the file updates automatically.
- **Deps:** T2.1, T1.3, T3.3.
- **Notes:** AC-15. Preserve any existing `data-comment-id` and other extra attributes.

### T3.6 — Delete flow from card
- **Deliverable:** Delete icon calls `removeComment` (T1.3) and writes back via the vault API. No confirmation. Verify Cmd/Ctrl+Z restores when a markdown editor for the file is focused.
- **Deps:** T1.3, T3.3.
- **Notes:** AC-16.

### T3.7 — Long-content expander
- **Deliverable:** CSS-based 3-line clamp on both quoted preview and comment body; *Show more* / *Show less* toggle button visible only when content overflows. Per-card state, not persisted.
- **Deps:** T3.3.
- **Notes:** AC-26.

### T3.8 — New-comment panel feedback
- **Deliverable:** After T2.2 inserts a span, panel scrolls to the new card and flashes it.
- **Deps:** T2.2, T3.3. Requires a small event bus or direct call from the command into the panel view.

### T3.9 — Stability across nearby edits
- **Deliverable:** Verify that typing characters outside any existing comment (but on the same line / nearby) does not break the panel's identification of the comment. The panel reparses on every `modify` event and re-binds positions; this should "just work" if T1.2 is correct, but covered explicitly for AC-12.
- **Deps:** T3.4.
- **Notes:** AC-12.

---

## Phase 4 — View-mode rendering

### T4.1 — Reading-mode post-processor
- **Deliverable:** `src/editor/readingMode.ts` registers a `MarkdownPostProcessor`. For each `span.mrc-comment`, adds class `mrc-comment-highlight`, sets `title` to the unescaped `data-comment` value, sets `role="note"`.
- **Deps:** T0.1.
- **Notes:** AC-20, AC-21.

### T4.2 — Live-preview decoration
- **Deliverable:** `src/editor/livePreview.ts` exporting a CodeMirror 6 `ViewPlugin`. For each `mrc-comment` span in the viewport:
  - Two atomic `Decoration.replace` ranges over the opening `<span ...>` tag and the closing `</span>` tag, with `inclusive: true` and `block: false`. These hide the tag bytes and prevent cursor placement inside them.
  - One `Decoration.mark` over the inner text with class `mrc-comment-highlight` and a `title` attribute holding the unescaped `data-comment` value.
- **Deps:** T1.2 (parser regex reused), T0.1.
- **Notes:** AC-20, AC-22. The inner text must remain editable — the user can place the cursor inside, type, delete, and select. Hidden tag ranges are atomic so character-level deletes don't shred them. On viewport changes, recompute the decoration set. **Empty-span stripping** lives in T4.4 (separate task) — this task only handles rendering.

### T4.3 — Styles
- **Deliverable:** `styles.css` with `.mrc-comment-highlight` (background `var(--mrc-highlight-color, #fff3a3)`, cursor pointer), flash keyframes for T3.4, expander styles for T3.7, panel card and empty-state layout.
- **Deps:** T4.1, T4.2, T3.3, T3.7.
- **Notes:** AC-24.

### T4.4 — Empty-span stripping
- **Deliverable:** On every `modify` event for an open markdown file, scan for `mrc-comment` spans with empty/whitespace inner text and rewrite the file with those spans removed (inner text already empty, so removal is just dropping the tags). Debounce by ~300ms to avoid fighting the user mid-type.
- **Deps:** T1.2, T1.3.
- **Notes:** AC-22. Be careful: the rewrite must be a no-op when nothing changes (don't trigger an infinite modify loop).

---

## Phase 5 — Whisper dictation

### T5.1 — `MediaRecorder` wrapper
- **Deliverable:** `src/recorder.ts` exporting a `Recorder` class: `start()`, `stop(): Promise<Blob>`, `onTick(seconds => void)`, 60s auto-stop. Cleans up the media stream on stop or error. Mime-type fallback chain: `audio/webm;codecs=opus` → `audio/webm` → `audio/mp4`.
- **Deps:** T0.1.

### T5.2 — Whisper API client
- **Deliverable:** Function `transcribe(blob, opts: { apiKey, baseUrl, model, languageHint? }): Promise<string>`. POSTs `multipart/form-data` to `${baseUrl.replace(/\/$/, '')}/audio/transcriptions` (PRD §4.3). Surfaces typed errors (`NoApiKey`, `NetworkError`, `ApiError`).
- **Deps:** T0.1.

### T5.3 — Mic button in modal
- **Deliverable:** Extend `CommentModal` (T2.1) with a mic button. Idle → recording (red dot + seconds) → transcribing (spinner). On result, append transcript to textarea with a leading space if textarea non-empty. On error, show `Notice`, keep modal open. Button disabled with tooltip when no API key.
- **Deps:** T2.1, T5.1, T5.2, T6.1 (needs settings to read API key — defer wiring until T6).
- **Notes:** AC-17, AC-18.

---

## Phase 6 — Settings

### T6.1 — Settings types + persistence
- **Deliverable:** `src/settings.ts` defining `MrcSettings` (API key, model, language hint, base URL, highlight color), default values, `loadData`/`saveData` integration in `main.ts`.
- **Deps:** T0.1.

### T6.2 — Settings tab UI
- **Deliverable:** `PluginSettingTab` rendering all fields per PRD §5, including the privacy notice block above the Whisper section.
- **Deps:** T6.1.
- **Notes:** AC-25. Mask the API key field. Color picker writes to `--mrc-highlight-color` on the document root immediately on change (AC-24).

---

## Phase 7 — Bulk removal

### T7.1 — `Remove all comments in current note` with confirmation
- **Deliverable:** Command + confirmation modal stating *"Remove N comments from this note?"* with Cancel / Remove buttons. On confirm, strip all `mrc-comment` spans, preserving inner text. Single editor transaction so Cmd/Ctrl+Z restores everything at once.
- **Deps:** T1.2, T1.3.
- **Notes:** AC-19.

---

## Phase 8 — Hardening & QA

### T8.1 — Acceptance-criteria pass
- **Deliverable:** Manually walk through AC-1 through AC-26 in the dev vault. Record any deviations as fixes.
- **Deps:** all preceding.

### T8.2 — Markdown-compatibility matrix
- **Deliverable:** For each row of PRD §6, create a fixture file and verify reading-mode rendering matches expectation. Cover `**bold**`, `_italic_`, `` `inline code` ``, `[link](url)`, `[[wikilink]]`, blockquote, list item, callout body, table cell, fenced/inline code rejection.
- **Deps:** T8.1.
- **Notes:** AC-5, AC-10.

### T8.3 — Parser fuzz pass
- **Deliverable:** Hand-craft a markdown file with: a canonical span; a span with reordered attributes; a span with extra classes; a span with multi-line opening tag; a span with `data-comment-id`; a span with `data-foo` extras; a malformed span (missing closing); a span with empty inner. Confirm the panel shows exactly the well-formed ones, an empty-inner span gets stripped (T4.4), and editing any well-formed one rewrites it to canonical form.
- **Deps:** T8.2.
- **Notes:** AC-22, AC-23.

### T8.4 — Robustness checks
- **Deliverable:** Verify the edge cases in PRD §7: malformed span (broken closing tag), duplicate identical comments at different positions and stability across nearby edits (AC-12), file rename while panel is open, recording past 60s, Whisper 401 / 429 / 500 responses, mic permission denied, panel state when no markdown file is active (AC-14).
- **Deps:** T8.3.

### T8.5 — Cross-platform sanity
- **Deliverable:** Run on macOS and Windows (Linux nice-to-have). Confirm shortcut bindings, mic capture, and `MediaRecorder` mime-type fallback.
- **Deps:** T8.4.

---

## Phase 9 — Release

### T9.1 — README + screenshots
- **Deliverable:** `README.md` with install instructions, usage GIF/screenshots, settings explanation, AI-prompt example, privacy note.
- **Deps:** T8.5.

### T9.2 — Community Plugins submission
- **Deliverable:** PR against `obsidianmd/obsidian-releases` adding the plugin entry. Tag and release `1.0.0`. Verify `versions.json` and `manifest.json` agree.
- **Deps:** T9.1.

---

## Suggested critical path

T0 → T1 (helpers + parser + block/code detection + selection validator) → T2 (working create flow) → T3.1–3.6 (panel + edit/delete + navigation) → T4 (rendering + empty-span stripping) → T6 + T5 (settings, then dictation) → T7 (bulk remove) → T8 (full QA) → T9.

Phase 4 and Phase 5/6 can be parallelized after Phase 3 lands.
