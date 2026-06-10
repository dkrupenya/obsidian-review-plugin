# Markdown Review Comments

Leave inline review comments on selections inside your Obsidian notes — the same way you'd leave comments in a Google Doc or on a pull request, but stored as plain markdown that travels with the file.

Each comment is a single HTML span wrapped around the selected text:

```html
<span class="mrc-comment" data-comment="Tighten this paragraph">selected text</span>
```

Because the comment lives inside the note, it survives syncing, version control, and — crucially — round-tripping through an AI model.

## Why this plugin exists: reviewing AI-generated notes

The plugin is built around one workflow:

1. **Ask an AI model to draft something** — a research note, a chapter, a meeting summary, a how-to — and paste the result into Obsidian.
2. **Read through and leave inline comments** on the parts you want changed. Select a phrase, run *Add comment to selection*, and type (or dictate) what you want fixed: *"too long"*, *"cite the source"*, *"rewrite in first person"*, *"this contradicts the previous paragraph"*.
3. **Ask the AI to apply your comments.** Open your AI assistant in the same vault (Claude Code, Cursor, Copilot, or any tool with file access) and give it a prompt like:

   > **Apply comments in `path/to/note.md`.** For each `<span class="mrc-comment" data-comment="…">…</span>`, rewrite the wrapped text according to the comment, then remove the span. Leave the rest of the note untouched.

   Because the feedback sits next to the exact text it applies to, revisions land precisely where you wanted them.
4. **Review the revised note.** If anything slipped through, repeat — or use *Remove all comments in current note* to strip whatever's left.

The side panel gives you a single scrollable list of every outstanding comment in the note, so you can work through them like a review queue.

## Features

- **Add comment to selection** — select text in the editor, run the command, type the comment. The selection must satisfy four rules, otherwise the command refuses with a notice:
  - **Non-empty** — you need to actually select something.
  - **No overlap** — the selection cannot touch, partially cover, contain, or sit inside another `mrc-comment` span. Comments never nest.
  - **Single block** — the selection cannot cross a blank line, heading, list-bullet shift, table separator, callout start, blockquote-marker transition, or fenced-code delimiter.
  - **Not inside code** — selections inside fenced code blocks or inline code spans are rejected so the span tag doesn't end up rendered as code.
- **Side panel** — toggle a panel listing every comment in the active note. Click to jump to the comment, edit it, or delete it.
- **Reading-mode rendering** — commented spans are highlighted; hovering shows the comment text as a tooltip.
- **Voice dictation** — record a comment by voice and have it transcribed via OpenAI Whisper (requires an API key in settings).
- **Bulk strip** — *Remove all comments in current note* unwraps every span in one undoable step.
- **Customizable highlight color** in settings.

## Commands

Open the command palette (`Cmd/Ctrl+P`) and search for:

- `Add comment to selection`
- `Toggle comments side panel`
- `Remove all comments in current note`

**Right after installing, bind `Add comment to selection` and `Toggle comments side panel` to hotkeys** in *Settings → Hotkeys*. These two are used constantly during a review pass and going through the command palette every time will slow you down. Suggested bindings (pick whatever doesn't conflict on your system): `Cmd/Ctrl+Shift+M` for *Add comment*, `Cmd/Ctrl+Shift+P` for *Toggle side panel*.

## Installation

### Via BRAT (recommended while the plugin is in beta)

1. Install the [BRAT](https://github.com/TfTHacker/obsidian42-brat) community plugin.
2. In BRAT: *Add Beta Plugin* → paste this repository's URL.
3. Enable *Markdown Review Comments* in *Settings → Community plugins*.

### Manual install

1. Download `manifest.json`, `main.js`, and `styles.css` from the latest [GitHub release](https://github.com/dkrupenya/obsidian-review-plugin/releases/latest).
2. Drop them into `<your-vault>/.obsidian/plugins/markdown-review-comments/`.
3. Reload Obsidian and enable the plugin in *Settings → Community plugins*.

## Settings

- **OpenAI API key** — required for voice dictation; never sent anywhere except the configured transcription endpoint.
- **Whisper model** — `gpt-4o-mini-transcribe` (default), `gpt-4o-transcribe`, or `whisper-1`.
- **Language hint** — optional ISO code (e.g. `en`, `ru`) to bias transcription.
- **Transcription endpoint** — defaults to OpenAI's audio endpoint; change to point at a self-hosted compatible server.
- **Highlight color** — applied to commented spans in both editor and reading modes.

## File format in detail

```html
<span class="mrc-comment" data-comment="Comment text">selected text</span>
```

- The comment text is stored escaped inside `data-comment` (quotes, ampersands, newlines, and `<` are encoded).
- The visible selection inside the span is preserved as-is, including any markdown formatting characters around it.
- Spans are never nested. Selections that would overlap an existing comment are rejected.
- Selections cannot cross a block boundary (blank line, heading, list bullet shift, fenced code, table separator, callout, blockquote transition) or sit inside code.

See `prd.md` in the repository for the complete specification.

## Limitations

- **Desktop only.** Voice dictation and a few editor APIs the plugin relies on are not available on mobile yet.
- Comments are stored as HTML, so notes containing them render unchanged in any markdown viewer that ignores unknown spans — the comment text becomes invisible to anything that isn't this plugin (which is the point).

## Contributing & development

See [README-DEV.md](README-DEV.md) for build instructions, the dev-vault wiring trick, and the test setup.

## License

MIT — see [LICENSE](LICENSE).
