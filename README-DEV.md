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

## Publishing a release

The plugin is distributed through GitHub releases. Both BRAT and the official community-plugins catalog read those releases directly — the catalog just adds a one-time entry pointing at this repo.

### Per-release checklist

For every version `X.Y.Z`:

1. **Bump versions** in three places, all to the same value:
   - `manifest.json` → `version`
   - `package.json` → `version`
   - `versions.json` → add a new entry `"X.Y.Z": "<minAppVersion>"` (use the same `minAppVersion` as `manifest.json`)
2. **Build**:
   ```bash
   npm run build
   ```
   This runs `tsc -noEmit` and produces a production `main.js`.
3. **Commit and push** the version bumps:
   ```bash
   git add manifest.json package.json versions.json
   git commit -m "Release X.Y.Z"
   git push
   ```
4. **Tag and push the tag**. The tag must be **exactly `X.Y.Z`** — no `v` prefix. Obsidian's auto-updater rejects `v0.1.0`.
   ```bash
   git tag X.Y.Z
   git push origin X.Y.Z
   ```
5. **Create the GitHub release** for that tag (`gh release create X.Y.Z` or the web UI) and attach **three separate files** as release assets:
   - `manifest.json`
   - `main.js`
   - `styles.css`

   Attach them as individual files, **not** inside a zip — Obsidian downloads them by name.

After publishing the release, BRAT users will pick it up on their next check automatically, and (if listed) the community catalog updater will too.

### First-time listing on the community catalog

To get the plugin into *Settings → Community plugins → Browse* (one-time submission):

1. Publish at least one GitHub release as described above.
2. Make sure the repo has:
   - `manifest.json` at the root, matching the published release.
   - A `LICENSE` file.
   - A user-facing `README.md` with description, install instructions, and screenshots.
3. Fork [`obsidianmd/obsidian-releases`](https://github.com/obsidianmd/obsidian-releases) and add an entry to `community-plugins.json` (alphabetised by `id`):
   ```json
   {
     "id": "markdown-review-comments",
     "name": "Markdown Review Comments",
     "author": "dkrupenya",
     "description": "Leave inline review comments on selections in your markdown notes.",
     "repo": "dkrupenya/obsidian-review-plugin"
   }
   ```
4. Open a PR following [their submission guidelines](https://docs.obsidian.md/Plugins/Releasing/Submission+requirements+for+plugins). Reviewers commonly ask for changes; expect a few rounds.

Subsequent releases do **not** require touching `community-plugins.json` — the catalog re-reads each repo's latest GitHub release on its own schedule.

### Pre-submission self-check

Quick things to verify before opening the listing PR:

- [ ] `manifest.json` has a non-empty `authorUrl`.
- [ ] `manifest.json` `id` matches the plugin folder name and the `community-plugins.json` entry.
- [ ] `isDesktopOnly` reflects reality — only `true` if the plugin genuinely cannot run on mobile.
- [ ] `versions.json` contains every released version, each mapped to the `minAppVersion` it shipped with.
- [ ] No `console.log` left in production code; no `innerHTML` assignments (reviewers flag both).
- [ ] No use of `var`, no leftover `// TODO` in shipped code paths.
- [ ] `LICENSE` file is present at the repo root.

## License

MIT — see [LICENSE](LICENSE).
