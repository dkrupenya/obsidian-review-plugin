/**
 * Side-panel ItemView listing every well-formed comment in the active file.
 * See PRD §4.5 and tasks.md T3.1.
 */

import { ItemView, TFile, WorkspaceLeaf } from "obsidian";
import type MarkdownReviewCommentsPlugin from "../main";
import { findComments } from "../parser";
import { keyOf, type LookupKey, keysEqual } from "./lookup";
import { renderCard } from "./card";

export const PANEL_VIEW_TYPE = "mrc-comments-panel";

export class CommentsPanelView extends ItemView {
	plugin: MarkdownReviewCommentsPlugin;
	private currentFile: TFile | null = null;
	private flashKey: LookupKey | null = null;
	private refreshScheduled = false;

	constructor(leaf: WorkspaceLeaf, plugin: MarkdownReviewCommentsPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return PANEL_VIEW_TYPE;
	}

	getDisplayText(): string {
		return "Comments";
	}

	getIcon(): string {
		return "message-square";
	}

	async onOpen(): Promise<void> {
		this.containerEl.children[1].addClass("mrc-panel-root");
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", () => this.refreshActiveFile()),
		);
		this.registerEvent(
			this.app.vault.on("modify", (f) => {
				if (this.currentFile && f.path === this.currentFile.path) {
					this.scheduleRefresh();
				}
			}),
		);
		this.registerEvent(
			this.app.vault.on("rename", (f, oldPath) => {
				if (this.currentFile && this.currentFile.path === oldPath) {
					this.currentFile = f as TFile;
					this.refresh();
				}
			}),
		);
		this.refreshActiveFile();
	}

	async onClose(): Promise<void> {
		// Nothing to clean up explicitly.
	}

	flashOnNextRender(key: LookupKey): void {
		this.flashKey = key;
		this.scheduleRefresh();
	}

	private refreshActiveFile(): void {
		const file = this.app.workspace.getActiveFile();
		this.currentFile = file && file.extension === "md" ? file : null;
		this.refresh();
	}

	private scheduleRefresh(): void {
		if (this.refreshScheduled) return;
		this.refreshScheduled = true;
		window.setTimeout(() => {
			this.refreshScheduled = false;
			this.refresh();
		}, 50);
	}

	async refresh(): Promise<void> {
		const root = this.containerEl.children[1] as HTMLElement;
		root.empty();

		if (!this.currentFile) {
			const empty = root.createDiv({ cls: "mrc-panel-empty" });
			empty.setText("Open a markdown file to view its comments.");
			return;
		}

		const file = this.currentFile;
		const source = await this.app.vault.read(file);
		const comments = findComments(source);

		const header = root.createDiv({ cls: "mrc-panel-header" });
		header.setText(`Comments (${comments.length})`);

		if (comments.length === 0) {
			const empty = root.createDiv({ cls: "mrc-panel-empty" });
			empty.setText("No comments in this note.");
			return;
		}

		const list = root.createDiv({ cls: "mrc-panel-list" });
		const flashKey = this.flashKey;
		this.flashKey = null;

		for (let i = 0; i < comments.length; i++) {
			const key = keyOf(comments, i);
			const card = renderCard(this.plugin, file, comments[i], key);
			list.appendChild(card);
			if (flashKey && keysEqual(flashKey, key)) {
				window.setTimeout(() => {
					card.scrollIntoView({ block: "center", behavior: "smooth" });
					card.addClass("mrc-flash");
					window.setTimeout(() => card.removeClass("mrc-flash"), 900);
				}, 30);
			}
		}
	}
}
