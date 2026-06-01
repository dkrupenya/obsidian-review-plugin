# Markdown Review Comments

Obsidian plugin that lets you attach inline review comments to selections in markdown notes. Comments are stored as a single HTML span:

```html
<span class="mrc-comment" data-comment="The comment text">selected text</span>
```

See `prd.md` for the full specification.

## Development

```bash
npm install
npm run dev      # esbuild watch — writes main.js next to manifest.json
npm run build    # type-check + production bundle
npm test         # run unit tests (vitest)
```

### Wiring into a dev vault

Symlink this repo into a test vault's plugins directory so Obsidian picks up the build output as you save:

```bash
# from this repo
ln -s "$(pwd)" "/path/to/TestVault/.obsidian/plugins/markdown-review-comments"
```

Then in Obsidian:

1. Settings → Community plugins → toggle the plugin on.
2. After code changes, run the command palette → "Reload app without saving" to pick up the rebuilt `main.js`.

Tip: install the *Hot Reload* community plugin in the dev vault to skip the manual reload step.

## License

MIT.
