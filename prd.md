# Markdown Review Comments — Product Requirements Document

**Plugin name:** Markdown Review Comments
**Plugin id:** `markdown-review-comments`
**License:** MIT
**Platforms (v1):** Obsidian desktop only (`isDesktopOnly: true`)
**Distribution (v1):** Obsidian Community Plugins directory
**Languages (v1):** English only (UI strings, notices, settings labels).

---

## 1. Problem & Goal

AI agents generate large volumes of markdown files. Users read these drafts and want a fast, low-friction way to leave inline feedback so they (or the agent) can act on it later.

**Primary goal:** Let a user select text in any markdown note, attach a written or dictated comment to it, and produce inline markup that is:

1. Trivially readable by any downstream AI agent with a minimal prompt.
2. Visually distinguishable in Obsidian's editor and reading view.
3. Discoverable through a side panel that lists every comment in the active note.

**Guiding principle:** Comments are a *second layer* over a markdown document. Inserting, editing, or removing a comment must never change how the underlying markdown formatting renders.

**Explicit non-goal:** The plugin does **not** integrate with, prompt, or orchestrate any AI agent. It is purely an authoring/viewing tool. How AI agents consume the markup is the user's responsibility (a one-line prompt like *"address every `<span class='mrc-comment'>` in this file and remove the markup"* is expected to suffice).

---

## 2. Comment Format (the source of truth)

Comments are stored inline in the markdown file as a single HTML span:

```html
<span class="mrc-comment" data-comment="The comment text">selected text</span>
```

The class name is prefixed with `mrc-` (matching the plugin id) to minimise collision with other plugins, snippets, or user CSS. Once shipped, this class name is part of the file format and will not be renamed lightly.

**Rationale**

- HTML spans are valid markdown — every parser and downstream tool round-trips them.
- The selected text remains inline and visible to humans and machines.
- A single attribute (`data-comment`) keeps the surface area minimal and the markup easy to grep, parse, and explain to an AI in one sentence.

### 2.1 Encoding rules

**Comment text (`data-comment` attribute value)**

- Stored as plain text. Multi-line content is allowed.
- The following characters are HTML-escaped: `"` → `&quot;`, `&` → `&amp;`, `<` → `&lt;`, newline → `&#10;`.
- No support for markdown syntax inside the comment body. The body is treated and displayed as plain text everywhere.

**Selected text (span inner content)**

The selected text is written into the span as faithfully as possible so the underlying markdown formatting keeps rendering exactly as it did before the comment was added.

- Only two characters are escaped: `<` → `&lt;` and `&` → `&amp;`. These are escaped only to keep the HTML well-formed; they are not markdown-significant, so escaping them does not change how markdown renders.
- Ampersands that are already part of a numeric or named entity (e.g. `&amp;`, `&#10;`, `&copy;`) are detected and left alone — no double-escaping.
- All markdown-significant characters (`*`, `_`, `` ` ``, `[`, `]`, `(`, `)`, `>`, `#`, `-`, `+`, `!`, `~`, `|`, `=`) are written verbatim. `**bold**`, `[link](url)`, inline code, etc. inside the selection continue to render in reading mode.
- `>`, `"`, `'` are also written verbatim (they are valid in element content and inside double-quoted attribute scopes; this keeps the source minimally noisy).
- When the parser reads the span back, it un-escapes only `&lt;` and `&amp;` to recover the original selection bytes.

**Examples**

| Original selection | Inner text in span |
| --- | --- |
| `2 < 3` | `2 &lt; 3` |
| `Tom & Jerry` | `Tom &amp; Jerry` |
| `**bold** _italic_ \`code\`` | `**bold** _italic_ \`code\`` |
| `[link](https://x)` | `[link](https://x)` |
| `"quoted"` | `"quoted"` |
| `already &amp; encoded` | `already &amp; encoded` (entity preserved) |

### 2.2 Optional attributes

An **optional** `data-comment-id` attribute is supported on the span (reserved for future integrations — e.g. external review tooling that needs stable IDs across edits). The v1 plugin does not generate IDs and does not rely on them; comments are identified at runtime by their position in the document. If a span already carries `data-comment-id`, the plugin preserves it verbatim on edit and never strips it.

No `data-created`, no `data-author`.

### 2.3 Selection rules

A new-comment command is rejected, with a `Notice`, in any of these cases:

1. **Empty selection.** Empty or whitespace-only selection — silent no-op.
2. **Intersects an existing comment.** The selection range intersects an existing `mrc-comment` span in *any* way: partial overlap on either side, fully contained inside an existing comment, or fully containing an existing comment. Notice: *"Selection overlaps an existing comment."*
3. **Multi-block.** See §2.4.
4. **Inside code.** The selection is inside a fenced code block (between `` ``` `` / `~~~` delimiters) or inside inline code (between backticks). Adding HTML markup there would either appear as literal text or break the code's rendering. Notice: *"Cannot comment inside code."*

### 2.4 Block-boundary definition

The selection is "multi-block" if, walking the source between `selection.from` and `selection.to`, *any* of the following boundary markers appears strictly between the endpoints (markers exactly at `from` or `to` don't count):

- A blank line (a line whose content is only whitespace).
- A fenced-code delimiter line (`` ``` `` or `~~~` at the line's start).
- A heading start (a line beginning with `#`).
- A table separator line (e.g. `|---|---|`) or a transition into/out of a pipe-table.
- A callout start (`> [!type]`).
- A new list-item bullet at the same or lower indent level than the start of the selection's line.
- A blockquote-marker transition (a line starting with `>` after a non-`>` line, or vice versa).

Notice: *"Please select text within a single block."*

This permits commenting on text inside a single list item, single blockquote line, single table cell, or single callout body.

---

## 3. User Stories

1. As a reader of an AI-generated note, I select a sentence, run a command, type "rephrase, this is unclear", press save, and see the sentence highlighted with my comment attached.
2. As a reader, I select a sentence, run the command, click the microphone, dictate "this section contradicts the intro", click stop, watch the transcript appear in the textarea, optionally edit it, save.
3. As a reviewer, I open the side panel and see every comment in the current note. I click one; the editor scrolls to it and the highlight briefly flashes.
4. As a reviewer, I click the edit (pencil) icon on a side-panel card; the modal reopens with the comment text pre-filled; I revise and save.
5. As a reviewer, I click the delete (trash) icon; the span is replaced with its inner text (no confirmation prompt in v1; reversible with Cmd/Ctrl+Z when the file is open in an editor — see §4.7).
6. As a reviewer who has finished addressing all feedback, I run *"Remove all comments in current note"*, confirm the count in the prompt, and watch the markup vanish, leaving clean prose.

---

## 4. UI

### 4.1 Command palette entries

| Command | Description |
| --- | --- |
| `Add comment to selection` | Opens the modal for the current selection. No default hotkey — users bind in Obsidian's Hotkeys settings. |
| `Toggle comments side panel` | Opens or focuses the side panel. |
| `Remove all comments in current note` | Strips every `mrc-comment` span in the active file, preserving inner text. Prompts for confirmation (modal showing the count of comments about to be removed). Reversible with Cmd/Ctrl+Z subject to the undo rules in §4.7. |

### 4.2 Comment modal

Layout, top to bottom:

1. **Selected text preview** — the highlighted text shown as a read-only block quote. Truncates with ellipsis if longer than ~3 lines.
2. **Comment textarea** — autofocused, multi-line, plain text. Resizable.
3. **Microphone button** — toggles recording. Visual state: idle (mic icon), recording (red dot + elapsed seconds), transcribing (spinner).
4. **Save** and **Cancel** buttons.

Keyboard:

- `Cmd/Ctrl + Enter` saves.
- `Esc` cancels (with confirmation only if textarea has unsaved content).
- `Tab` cycles between textarea, mic, Save, Cancel.

Edit mode: same modal, pre-filled with existing comment text. Save updates the `data-comment` attribute in place.

### 4.3 Voice dictation (Whisper)

- Push-to-record: click mic to start, click again to stop. Stops automatically at **60 seconds**.
- Audio is captured via `MediaRecorder` (browser MediaStream API in Electron), encoded as `webm/opus`.
- The settings store a **full transcription endpoint URL** (default `https://api.openai.com/v1/audio/transcriptions`); the plugin POSTs the audio blob (as `multipart/form-data`) to that URL verbatim, after stripping any trailing slash. This avoids path-mangling assumptions and works unchanged for OpenAI-compatible providers whose transcription path differs from `/audio/transcriptions`.
- On success, the transcript is appended to the textarea (cursor at end). User can edit before saving.
- On failure (no API key, network error, API error, no microphone permission), show an Obsidian `Notice` with the error and keep the modal open. The user can still type the comment manually.
- Microphone button is disabled (with tooltip explaining why) if no API key is configured.

### 4.4 Highlight rendering

- **Live preview (CodeMirror 6):** A `ViewPlugin` builds two atomic decorations over the opening `<span ...>` tag and the closing `</span>` tag (hiding them from view and from cursor placement), and a `Decoration.mark` over the inner text with class `mrc-comment-highlight` and a native `title` attribute set to the unescaped `data-comment` value.
  - The **inner text remains editable**: the user can place the cursor inside the highlight, type, delete, and select through it normally. Selections that originate outside the span and pass through it copy only the inner text (the hidden tags are not included in the clipboard contents) — this is an accepted limitation.
  - If the user deletes the entire inner text, the next parser pass treats the span as an empty comment and the plugin **silently strips** the now-empty opening/closing tags on the next file save or panel refresh.
  - Native HTML `title` is accepted as the v1 tooltip; a styled custom popover is a later enhancement.
- **Reading mode:** A `MarkdownPostProcessor` finds `span.mrc-comment` elements in the rendered HTML, adds the highlight class, sets `title` to the unescaped `data-comment` value, and sets `role="note"` for screen-reader accessibility.
- **Source mode:** No decoration. Raw HTML is visible as-is (intentional — source mode is "show me what's on disk").

Highlight style: yellow background by default (`background-color: var(--mrc-highlight-color, #fff3a3)`), with cursor pointer. Color is exposed in settings.

### 4.5 Side panel

A right-pane Obsidian view (`ItemView`), keyed to the **active file** (not the active *view*). Updates when the active file changes or when the active file is modified.

Per-comment card:

```
┌─────────────────────────────────────────┐
│ "selected text excerpt, truncated…"     │   ← quoted, italic, dim
│ The comment text the user wrote.        │   ← primary text
│                              [✎]  [🗑]   │   ← edit / delete
└─────────────────────────────────────────┘
```

Behavior:

- Cards listed in document order (top-to-bottom occurrence in the file).
- **Click on card body → scroll to span and flash highlight.** Behavior by view state:
  - Active view is a markdown editor (live preview or source) showing the same file → scroll/select the span in place, flash highlight.
  - Active view is the same file in reading mode → scroll to the rendered span and flash it (no view switch).
  - The file is open in another tab → switch focus to that tab, then scroll/flash.
  - The file is not open in any tab → open it in a new tab (in live preview mode), then scroll/flash.
- **Edit / delete buttons.** These work regardless of whether a markdown view is open, but the mutation path differs (see §4.7 for routing and undo implications). After mutation, if a view of the file is open it refreshes automatically; if not, the change is persisted and visible next time the file is opened.
- **Empty / no-active-file state.** When no markdown file is the active file (e.g. the user is on a non-markdown view), the panel shows: *"Open a markdown file to view its comments."*
- Edit icon → opens the modal pre-filled.
- Delete icon → removes the span, preserving inner text. No confirmation. Reversible per §4.7.
- Header shows a comment count.
- **Long content truncation:** Both the quoted-text preview and the comment body collapse to a fixed line clamp (default 3 lines each) and show a *"Show more"* affordance when the content overflows. Clicking expands the card; *"Show less"* collapses it back. State is per-card, not persisted.

Newly created comments cause the panel to scroll to the new card and flash it.

### 4.6 Post-create cursor

After saving a new comment, the cursor is placed immediately **after** the newly inserted `</span>`. The side panel briefly highlights the new entry. The original selection is dropped.

### 4.7 Mutation routing and undo

Plugin-driven mutations (creating, editing, deleting a single comment, and the bulk `Remove all comments` command) write back to the file in one of two ways depending on whether a markdown view of the target file is currently open in any workspace leaf.

1. **Editor-mediated path (preferred).** If any leaf shows the file in a markdown view (live preview or source), the mutation is applied as a single `editor.transaction` on that view's CodeMirror state. The change participates in that editor's undo history and is reversible with **Cmd/Ctrl+Z** while the editor is focused. The bulk `Remove all comments` command groups every span removal into one transaction so a single undo restores the file.
2. **Vault-write path (fallback).** If no leaf shows the file, the mutation is applied via the vault API (`vault.modify`). The file on disk updates, but the change does **not** land in any editor undo stack — **there is no undo for these mutations in v1.** Users who need reversibility should open the file in an editor before acting from the panel.

This is a deliberate v1 limitation. A future version may add a plugin-level undo stack to cover the vault-write path; for v1 the rule is: *if it matters that you can undo, have the file open*.

The confirmation modal for `Remove all comments` shows a small notice when no markdown view of the file is currently open: *"This file isn't open in an editor; the removal will not be undoable. Open the file first if you want to be able to revert."*

---

## 5. Settings

| Setting | Type | Default | Notes |
| --- | --- | --- | --- |
| OpenAI API key | password input | empty | Stored in plugin data (plain JSON, standard Obsidian practice). Field is masked in the UI. Mic button disabled when empty. |
| Whisper model | dropdown | `gpt-4o-mini-transcribe` | Options: `whisper-1`, `gpt-4o-transcribe`, `gpt-4o-mini-transcribe`. |
| Language hint | text (ISO 639-1) | empty (auto-detect) | Sent as the `language` form field to the transcription API. There is no per-modal override; this is the only place users set it. |
| Transcription endpoint URL | text | `https://api.openai.com/v1/audio/transcriptions` | Full URL the plugin POSTs to. No path mangling. Trailing slashes are stripped. |
| Highlight color | color picker | `#fff3a3` | Applied via CSS variable `--mrc-highlight-color`. |

**Privacy notice (rendered inline in the settings tab, near the API key field):**

> Voice dictation uploads your recorded audio to the transcription endpoint configured above (OpenAI by default). Audio leaves your machine when you stop a recording. Comments typed manually are stored locally and never transmitted. If you do not want any audio sent off-device, leave the API key empty — the microphone button will stay disabled.

---

## 6. Markdown compatibility

The plugin's rule is: *don't break existing rendering*. Concretely:

| Selection in source | Span produced | Renders as |
| --- | --- | --- |
| `**bold**` inside a paragraph | `<span class="mrc-comment" data-comment="x">**bold**</span>` | bold text, highlighted |
| `[label](https://x)` | `<span class="mrc-comment" data-comment="x">[label](https://x)</span>` | a clickable link, highlighted |
| `[[wikilink]]` | `<span class="mrc-comment" data-comment="x">[[wikilink]]</span>` | resolved Obsidian wikilink, highlighted |
| A line inside a `> blockquote` | span wraps the text portion only; blockquote prefix `>` is outside the span | blockquoted text, the inner portion highlighted |
| A bullet's text in `- item` | span wraps only `item` text; the `- ` marker stays outside | list item with highlighted text |
| Text inside a callout body line | same — wraps the text portion | callout with highlighted text |
| Text inside a pipe-table cell | wraps cell text only | table cell with highlighted text |
| Text inside a fenced code block | **rejected** (see §2.3 rule 4) | — |
| Text inside inline code (between `` ` ``) | **rejected** (see §2.3 rule 4) | — |
| Text containing `<` or `&` | only those two characters escaped (`&lt;`, `&amp;`); everything else verbatim | identical to the original rendering |
| Text containing existing HTML like `<em>x</em>` | `<` characters escaped → HTML tags become literal text inside the span | the inner HTML stops being parsed as HTML (acceptable: commenting on raw-HTML content is rare and the alternative breaks the parser) |

---

## 7. Robustness & Edge Cases

- **Malformed spans.** The parser is lenient (see §10.1). Anything it cannot parse is silently ignored: not shown in the panel, no auto-repair. User can fix manually in source mode.
- **Empty spans.** A span with empty or whitespace-only inner text is treated as malformed and silently stripped on the next file save or panel refresh.
- **Identical duplicate comments and stale ranges.** Two spans with identical inner text and identical `data-comment` at different positions are distinct entries in the panel. Cached `from/to` ranges in rendered cards may go stale between render and click if the document changes (e.g. another tool edits the file, the user types, or another panel action mutates the file).
  - To stay correct, every panel action (navigate / edit / delete) **reparses the file's current contents immediately before acting**, then locates the target by a stable lookup key — the tuple `(inner text, comment text, occurrence index)`, where *occurrence index* is the 0-based position among comments sharing the same `(inner text, comment text)` in document order at the time of the original render.
  - If the reparse yields a match for the tuple, the action uses the freshly-located range.
  - If no match is found (the comment was edited, deleted, or its inner text mutated), the action is aborted with a notice: *"This comment has changed; refreshing the panel."* and the panel re-renders from the new parse.
- **File renamed/moved.** Panel re-binds to the new active file path; comments are stored inline so nothing breaks.
- **User edits a span manually.** Next reparse picks up the new state. If they corrupt the span beyond what the lenient parser accepts, it disappears from the panel.
- **Cursor inside the highlight in live preview.** Supported; the user can type, delete, and select normally. The wrapping tags are atomic and won't be partially deleted by character-level edits.
- **Whisper recording over 60s.** Auto-stop fires, audio so far is transcribed.
- **Whisper API rate limit / 5xx.** Show notice with error message. Recording is not retried automatically.
- **No editable markdown view active when clicking a panel card.** Panel opens the file (see §4.5).

---

## 8. Out of Scope (v1)

- Mobile (iOS/Android) support.
- Non-English UI / translation framework.
- AI agent orchestration of any kind.
- Comment threading or replies.
- Resolved/unresolved status tracking.
- Comment categories or tags.
- Multi-user attribution.
- Timestamps.
- Vault-wide comment search/index.
- Export of comments to a separate review file.
- Browser SpeechRecognition fallback for offline dictation.
- Inline (right-click) edit/delete on the span itself — only the side panel offers those.
- Custom styled hover popover for comments (the native `title` tooltip is accepted for v1).
- Commenting inside code (fenced or inline).

---

## 9. Tech Stack & Project Layout

- TypeScript, targeting Obsidian's plugin API (manifest `minAppVersion`: latest stable).
- CodeMirror 6 (`@codemirror/view`, `@codemirror/state`) for live-preview decorations.
- Build with `esbuild` (Obsidian's standard plugin template).
- No backend. All requests go from the Obsidian client directly to OpenAI (or user-configured base URL).
- Suggested layout:

```
markdown-review-comments/
├── manifest.json
├── package.json
├── esbuild.config.mjs
├── styles.css
├── src/
│   ├── main.ts                 // Plugin entry, command/setting registration
│   ├── settings.ts             // Settings tab + types
│   ├── modal.ts                // Comment modal (create + edit)
│   ├── recorder.ts             // MediaRecorder wrapper + Whisper client
│   ├── parser.ts               // Find/parse mrc-comment spans in a file
│   ├── editor/
│   │   ├── livePreview.ts      // CodeMirror ViewPlugin
│   │   └── readingMode.ts      // Markdown post-processor
│   ├── panel/
│   │   ├── view.ts             // ItemView for the side panel
│   │   └── card.ts             // Per-comment card render + handlers
│   └── util/
│       ├── escape.ts           // HTML attribute / inner-text escaping
│       ├── selection.ts        // Selection validation + span insertion
│       └── blocks.ts           // Block-boundary detection (§2.4)
└── prd.md
```

---

## 10. Parser specification

### 10.1 Acceptance

The parser accepts any `<span>` whose attributes satisfy:

- The opening tag name is `span` (case-insensitive).
- The `class` attribute contains the token `mrc-comment` (any position in the class list; tokens are whitespace-separated). Other classes may coexist.
- A `data-comment` attribute is present with a double-quoted value.
- Optional `data-comment-id` and other `data-*` attributes are tolerated and preserved on edit.
- Attributes may appear in any order.
- Whitespace and newlines are allowed between attributes inside the opening tag.
- Attribute and tag names are matched case-insensitively.
- Single-quoted attribute values are **not** supported (avoids escaping ambiguity).

### 10.2 Canonical output

The plugin always writes the canonical form:

```html
<span class="mrc-comment" data-comment="...">inner text</span>
```

If a `data-comment-id` already existed, it is preserved as the last `data-*` attribute:

```html
<span class="mrc-comment" data-comment="..." data-comment-id="abc">inner</span>
```

Reading a non-canonical-but-valid span and editing it through the plugin rewrites it to the canonical form (this is a known behavior: hand-formatted spans get normalized).

---

## 11. Acceptance Criteria (v1)

1. Selecting text within a single block and running `Add comment to selection` opens the modal pre-populated with that selection in the quoted preview.
2. Saving a non-empty comment replaces the selection with the canonical `mrc-comment` span and places the cursor after `</span>`.
3. Comment text containing `"`, `&`, `<`, and newlines round-trips losslessly through save → reload → display in the modal and the panel.
4. Selected text containing `<`, `>`, and `&` is preserved exactly when read back (after un-escaping `&lt;` and `&amp;`).
5. Selected text containing markdown formatting (`**bold**`, `_italic_`, `` `code` ``, `[link](url)`, `[[wikilink]]`) renders identically in reading mode after being wrapped in a comment.
6. Selecting across two paragraphs produces a notice and no edit.
7. Selecting text whose range intersects an existing `mrc-comment` span — partial overlap, fully contained inside, or fully containing — produces a notice and no edit.
8. Selecting text inside a fenced code block produces a notice and no edit.
9. Selecting text inside inline code (between backticks) produces a notice and no edit.
10. Commenting on text inside a single list item, single blockquote line, single table cell, and single callout body each succeed; commenting on a selection that crosses any of those boundaries is rejected.
11. The side panel lists every well-formed comment in the active file in document order, updates when the file changes, and shows zero entries when no comments exist.
12. After typing characters near (but outside) a comment, the comment continues to appear correctly in the panel with the same content; clicking it still scrolls to the correct span — verified by reparsing the file at click time, not by relying on a cached range. If a comment is mutated by another path between render and click, the action is aborted with a notice and the panel re-renders.
13. Clicking a panel card scrolls the editor to the span and flashes the highlight, regardless of whether the file is in live preview, source, or reading mode; if the file is not open, it is opened in a new tab first.
14. When no markdown file is active, the panel shows an empty-state message instead of stale data.
15. The edit button reopens the modal pre-filled; saving updates the `data-comment` attribute in place without altering the inner text. A pre-existing `data-comment-id` on the span is preserved.
16. The delete button replaces the span with its inner text. When a markdown view of the file is open, the deletion is reversible with Cmd/Ctrl+Z in that view. When no view of the file is open, the deletion is persisted via `vault.modify` and is not reversible via editor undo (per §4.7).
17. With an API key configured, clicking the mic, speaking, and clicking stop populates the textarea with a transcript. Without a key, the mic button is disabled with a tooltip.
18. Recording auto-stops at 60s.
19. The `Remove all comments in current note` command shows a confirmation modal stating how many comments will be removed. When a markdown view of the file is open, the confirmation submits as a single editor transaction and one Cmd/Ctrl+Z restores every span. When no view is open, the confirmation modal additionally warns that the removal will not be undoable, and the removal is persisted via `vault.modify` without an editor undo entry (per §4.7).
20. In reading mode and live preview, comments are visibly highlighted; in source mode, the raw HTML is visible.
21. In reading mode, rendered comment spans carry `role="note"` so screen readers announce them.
22. In live preview, the cursor can be placed inside the highlighted text and the user can type, delete, and select normally; deleting the entire inner text causes the empty span to be stripped silently on the next save/refresh.
23. The parser accepts a hand-edited span with reordered attributes, extra classes, and multi-line whitespace in the opening tag; editing it through the plugin rewrites it to canonical form.
24. Highlight color is configurable in settings and applied immediately.
25. The settings tab displays the privacy notice from §5 above the Whisper-related fields.
26. In the side panel, comments whose quoted text or comment body exceeds the line clamp show a *"Show more"* control that expands the card; collapsing returns it to the clamped state.
27. If a panel card is clicked (navigate/edit/delete) after the underlying comment was changed or removed by another path since the card was rendered, the action is aborted with a notice and the panel re-renders from a fresh parse — no operation is applied to the wrong span.

---

## 12. Open Questions / Future Considerations

**Deferred to a v1.x roadmap (not blockers):**

- Mobile (iOS/Android) support, including Whisper recording on mobile WebView.
- A `Copy all comments as plain list` command for pasting feedback into chat tools.
- Auto-generating `data-comment-id` when creating comments (currently the attribute is preserved if present but never created by the plugin).
- Custom styled hover popover to replace the native `title` tooltip.
- Translation / i18n framework.
- Surfacing empty / malformed spans in the panel with a fix-it link (currently silently ignored).

**No known blocking unknowns remain for v1.** Anything discovered during implementation will be raised separately.
