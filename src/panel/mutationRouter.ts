/**
 * Routes mutations between the editor-mediated path (when a markdown view of
 * the target file is open) and the vault-write path (when it is not). See
 * PRD §4.7 and tasks.md T3.11.
 *
 * The editor-mediated path uses a single `editor.transaction` so the change is
 * a single undoable step. The vault-write path uses `vault.process` (atomic
 * read-modify-write) and is not reversible via editor undo.
 */

import { App, MarkdownView, TFile, WorkspaceLeaf } from "obsidian";

export interface MutationResult {
	undoable: boolean;
}

export function findOpenView(app: App, file: TFile): MarkdownView | null {
	const leaves: WorkspaceLeaf[] = app.workspace.getLeavesOfType("markdown");
	const active = app.workspace.getActiveViewOfType(MarkdownView);
	if (active && active.file?.path === file.path) return active;
	for (const leaf of leaves) {
		const v = leaf.view as MarkdownView;
		if (v?.file?.path === file.path) return v;
	}
	return null;
}

interface DiffRange {
	from: number;
	to: number;
	insert: string;
}

function minimalDiff(a: string, b: string): DiffRange {
	let p = 0;
	const minLen = Math.min(a.length, b.length);
	while (p < minLen && a.charCodeAt(p) === b.charCodeAt(p)) p++;
	let sa = a.length;
	let sb = b.length;
	while (sa > p && sb > p && a.charCodeAt(sa - 1) === b.charCodeAt(sb - 1)) {
		sa--;
		sb--;
	}
	return { from: p, to: sa, insert: b.slice(p, sb) };
}

export async function applyMutation(
	app: App,
	file: TFile,
	mutator: (source: string) => string,
): Promise<MutationResult> {
	const view = findOpenView(app, file);
	if (view) {
		const editor = view.editor;
		const src = editor.getValue();
		const out = mutator(src);
		if (out === src) return { undoable: true };
		const diff = minimalDiff(src, out);
		editor.transaction({
			changes: [
				{
					from: editor.offsetToPos(diff.from),
					to: editor.offsetToPos(diff.to),
					text: diff.insert,
				},
			],
		});
		return { undoable: true };
	}
	await app.vault.process(file, mutator);
	return { undoable: false };
}
