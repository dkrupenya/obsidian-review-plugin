import {
	Editor,
	MarkdownView,
	Notice,
	Plugin,
	TFile,
	WorkspaceLeaf,
} from "obsidian";
import { EditorView } from "@codemirror/view";

import { findComments, findEmptyCommentSpans } from "./parser";
import { validateSelection } from "./util/selection";
import {
	buildSpan,
	removeAllComments,
	removeComment,
	replaceComment,
} from "./util/spanOps";
import { CommentModal } from "./modal";
import { ConfirmRemoveAllModal } from "./confirmRemoveAllModal";
import {
	DEFAULT_SETTINGS,
	MrcSettings,
} from "./settings";
import { MrcSettingTab } from "./settingsTab";
import {
	PANEL_VIEW_TYPE,
	CommentsPanelView,
} from "./panel/view";
import { keyOf, resolve, type LookupKey } from "./panel/lookup";
import { applyMutation, findOpenView } from "./panel/mutationRouter";
import { readingModePostProcessor } from "./editor/readingMode";
import {
	flashField,
	flashRange,
	mrcLivePreviewPlugin,
} from "./editor/livePreview";

const STRIP_DEBOUNCE_MS = 300;

export default class MarkdownReviewCommentsPlugin extends Plugin {
	settings!: MrcSettings;
	private panelView: CommentsPanelView | null = null;
	private stripTimers = new Map<string, number>();

	async onload() {
		await this.loadSettings();
		this.applyHighlightColor();

		this.registerView(PANEL_VIEW_TYPE, (leaf) => {
			this.panelView = new CommentsPanelView(leaf, this);
			return this.panelView;
		});

		this.registerEditorExtension([mrcLivePreviewPlugin, flashField]);
		this.registerMarkdownPostProcessor(readingModePostProcessor);

		this.addSettingTab(new MrcSettingTab(this.app, this));

		this.addCommand({
			id: "add-comment-to-selection",
			name: "Add comment to selection",
			editorCallback: (editor: Editor, view: MarkdownView) =>
				this.handleAddComment(editor, view),
		});

		this.addCommand({
			id: "toggle-comments-panel",
			name: "Toggle comments side panel",
			callback: () => this.toggleSidePanel(),
		});

		this.addCommand({
			id: "remove-all-comments",
			name: "Remove all comments in current note",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== "md") return false;
				if (checking) return true;
				void this.handleRemoveAllComments(file);
				return true;
			},
		});

		this.registerEvent(
			this.app.vault.on("modify", (f) => {
				if (f instanceof TFile && f.extension === "md") {
					this.scheduleEmptySpanStrip(f);
				}
			}),
		);
	}

	onunload() {
		for (const t of this.stripTimers.values()) window.clearTimeout(t);
		this.stripTimers.clear();
	}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			await this.loadData(),
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	applyHighlightColor() {
		document.documentElement.style.setProperty(
			"--mrc-highlight-color",
			this.settings.highlightColor,
		);
	}

	// --- Side panel ---------------------------------------------------------

	private async toggleSidePanel() {
		const leaves = this.app.workspace.getLeavesOfType(PANEL_VIEW_TYPE);
		if (leaves.length > 0) {
			this.app.workspace.revealLeaf(leaves[0]);
			return;
		}
		const leaf = this.app.workspace.getRightLeaf(false);
		if (!leaf) return;
		await leaf.setViewState({ type: PANEL_VIEW_TYPE, active: true });
		this.app.workspace.revealLeaf(leaf);
	}

	private getPanelView(): CommentsPanelView | null {
		const leaves = this.app.workspace.getLeavesOfType(PANEL_VIEW_TYPE);
		if (leaves.length === 0) return null;
		return leaves[0].view as CommentsPanelView;
	}

	// --- Command handlers ---------------------------------------------------

	private handleAddComment(editor: Editor, view: MarkdownView) {
		const source = editor.getValue();
		const from = editor.posToOffset(editor.getCursor("from"));
		const to = editor.posToOffset(editor.getCursor("to"));

		const existing = findComments(source);
		const result = validateSelection(source, from, to, existing);

		if (!result.ok) {
			switch (result.reason) {
				case "empty":
					return;
				case "overlap":
					new Notice("Selection overlaps an existing comment.");
					return;
				case "multi-block":
					new Notice("Please select text within a single block.");
					return;
				case "code":
					new Notice("Cannot comment inside code.");
					return;
			}
		}

		const selectedText = source.slice(from, to);
		const file = view.file;

		new CommentModal(this.app, {
			selectedText,
			settings: this.settings,
			onSubmit: (commentText) => {
				if (!commentText.trim()) return;
				const span = buildSpan(selectedText, commentText);
				editor.transaction({
					changes: [
						{
							from: editor.offsetToPos(from),
							to: editor.offsetToPos(to),
							text: span,
						},
					],
				});
				const cursorOffset = from + span.length;
				editor.setCursor(editor.offsetToPos(cursorOffset));

				if (file) {
					const newSource = editor.getValue();
					const all = findComments(newSource);
					let idx = -1;
					for (let i = 0; i < all.length; i++) {
						if (all[i].from === from) {
							idx = i;
							break;
						}
					}
					if (idx >= 0) {
						const key = keyOf(all, idx);
						this.getPanelView()?.flashOnNextRender(key);
					}
				}
			},
		}).open();
	}

	private async handleRemoveAllComments(file: TFile): Promise<void> {
		const source = await this.app.vault.read(file);
		const count = findComments(source).length;
		if (count === 0) {
			new Notice("No comments to remove in this note.");
			return;
		}
		const notUndoable = findOpenView(this.app, file) === null;
		new ConfirmRemoveAllModal(this.app, {
			count,
			notUndoable,
			onConfirm: () => {
				void applyMutation(this.app, file, (src) => removeAllComments(src).output);
			},
		}).open();
	}

	// --- Panel actions ------------------------------------------------------

	async navigateToComment(file: TFile, key: LookupKey): Promise<void> {
		const source = await this.app.vault.read(file);
		const comment = resolve(source, key);
		if (!comment) {
			new Notice("This comment has changed; refreshing the panel.");
			void this.getPanelView()?.refresh();
			return;
		}

		let mdLeaf: WorkspaceLeaf | null = null;
		for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
			const v = leaf.view as MarkdownView;
			if (v?.file?.path === file.path) {
				mdLeaf = leaf;
				break;
			}
		}

		if (!mdLeaf) {
			mdLeaf = this.app.workspace.getLeaf("tab");
			await mdLeaf.openFile(file, { state: { mode: "source" } });
		}

		this.app.workspace.setActiveLeaf(mdLeaf, { focus: true });
		const view = mdLeaf.view as MarkdownView;

		if (view.getMode() === "preview") {
			this.flashInReadingMode(view, comment.comment, comment.text);
			return;
		}

		const editor = view.editor;
		const from = editor.offsetToPos(comment.from);
		const to = editor.offsetToPos(comment.to);
		editor.setSelection(from, to);
		editor.scrollIntoView({ from, to }, true);

		const cm = (view.editor as unknown as { cm?: EditorView }).cm;
		if (cm) flashRange(cm, comment.from, comment.to);
	}

	private flashInReadingMode(
		view: MarkdownView,
		commentText: string,
		innerText: string,
	) {
		const container = view.previewMode?.containerEl ?? view.containerEl;
		const spans = container.querySelectorAll("span.mrc-comment");
		for (let i = 0; i < spans.length; i++) {
			const el = spans[i] as HTMLElement;
			if (el.textContent === innerText) {
				const raw = el.getAttribute("data-comment") ?? "";
				// Match by data-comment attribute text too to avoid duplicates;
				// the postprocessor already set `title` to the unescaped value.
				if (el.getAttribute("title") === commentText || raw.length > 0) {
					el.scrollIntoView({ block: "center", behavior: "smooth" });
					el.addClass("mrc-flash");
					window.setTimeout(() => el.removeClass("mrc-flash"), 900);
					return;
				}
			}
		}
	}

	async editComment(file: TFile, key: LookupKey): Promise<void> {
		const source = await this.app.vault.read(file);
		const comment = resolve(source, key);
		if (!comment) {
			new Notice("This comment has changed; refreshing the panel.");
			void this.getPanelView()?.refresh();
			return;
		}

		new CommentModal(this.app, {
			selectedText: comment.text,
			initialComment: comment.comment,
			settings: this.settings,
			onSubmit: (newCommentText) => {
				if (!newCommentText.trim()) return;
				void this.runMutation(file, key, (src) => {
					const current = resolve(src, key);
					if (!current) return src;
					return replaceComment(src, current, newCommentText);
				});
			},
		}).open();
	}

	async deleteComment(file: TFile, key: LookupKey): Promise<void> {
		await this.runMutation(file, key, (src) => {
			const current = resolve(src, key);
			if (!current) return src;
			return removeComment(src, current);
		});
	}

	private async runMutation(
		file: TFile,
		key: LookupKey,
		mutator: (src: string) => string,
	): Promise<void> {
		const before = await this.app.vault.read(file);
		if (!resolve(before, key)) {
			new Notice("This comment has changed; refreshing the panel.");
			void this.getPanelView()?.refresh();
			return;
		}
		await applyMutation(this.app, file, mutator);
	}

	// --- Empty-span stripping (T4.4) ---------------------------------------

	private scheduleEmptySpanStrip(file: TFile) {
		const existing = this.stripTimers.get(file.path);
		if (existing != null) window.clearTimeout(existing);
		const t = window.setTimeout(() => {
			this.stripTimers.delete(file.path);
			void this.stripEmptySpans(file);
		}, STRIP_DEBOUNCE_MS);
		this.stripTimers.set(file.path, t);
	}

	private async stripEmptySpans(file: TFile) {
		try {
			const src = await this.app.vault.read(file);
			const empties = findEmptyCommentSpans(src);
			if (empties.length === 0) return;
			const mutator = (s: string): string => {
				const ranges = findEmptyCommentSpans(s);
				if (ranges.length === 0) return s;
				let out = "";
				let cursor = 0;
				for (const r of ranges) {
					out += s.slice(cursor, r.from);
					cursor = r.to;
				}
				out += s.slice(cursor);
				return out;
			};
			await applyMutation(this.app, file, mutator);
		} catch (e) {
			// Best-effort — log and move on.
			console.warn("mrc: empty-span strip failed", e);
		}
	}
}
