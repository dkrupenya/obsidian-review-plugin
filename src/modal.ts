import { App, Modal, Setting } from "obsidian";

export interface CommentModalOptions {
	selectedText: string;
	initialComment?: string;
	onSubmit: (commentText: string) => void;
}

/**
 * Comment modal — text-only (T2.1). Microphone button is added in T5.3.
 * Layout per PRD §4.2: selected-text preview, textarea, Save / Cancel.
 * Keyboard: Cmd/Ctrl+Enter saves, Esc cancels (with confirm if dirty), Tab cycles.
 */
export class CommentModal extends Modal {
	private opts: CommentModalOptions;
	private textarea!: HTMLTextAreaElement;
	private saveButton!: HTMLButtonElement;
	private cancelButton!: HTMLButtonElement;
	private submitted = false;

	constructor(app: App, opts: CommentModalOptions) {
		super(app);
		this.opts = opts;
	}

	onOpen() {
		const { contentEl, titleEl } = this;
		titleEl.setText(
			this.opts.initialComment !== undefined ? "Edit comment" : "Add comment",
		);
		contentEl.addClass("mrc-comment-modal");

		const preview = contentEl.createEl("blockquote", { cls: "mrc-selection-preview" });
		preview.setText(this.opts.selectedText);

		this.textarea = contentEl.createEl("textarea", {
			cls: "mrc-comment-textarea",
		});
		this.textarea.rows = 5;
		this.textarea.placeholder = "Write your comment…";
		this.textarea.value = this.opts.initialComment ?? "";

		const buttonRow = contentEl.createDiv({ cls: "mrc-modal-buttons" });
		new Setting(buttonRow)
			.addButton((b) =>
				b
					.setButtonText("Cancel")
					.onClick(() => this.attemptClose())
					.then((btn) => {
						this.cancelButton = btn.buttonEl;
					}),
			)
			.addButton((b) =>
				b
					.setButtonText("Save")
					.setCta()
					.onClick(() => this.submit())
					.then((btn) => {
						this.saveButton = btn.buttonEl;
					}),
			);

		this.textarea.addEventListener("keydown", (evt) => {
			if ((evt.metaKey || evt.ctrlKey) && evt.key === "Enter") {
				evt.preventDefault();
				this.submit();
			}
		});

		this.scope.register([], "Escape", (evt) => {
			evt.preventDefault();
			this.attemptClose();
			return false;
		});

		window.setTimeout(() => this.textarea.focus(), 0);
	}

	private submit() {
		const text = this.textarea.value;
		if (!text.trim()) return;
		this.submitted = true;
		this.opts.onSubmit(text);
		this.close();
	}

	private isDirty(): boolean {
		const initial = this.opts.initialComment ?? "";
		return this.textarea.value !== initial;
	}

	private attemptClose() {
		if (this.isDirty()) {
			const confirm = window.confirm("Discard unsaved comment?");
			if (!confirm) return;
		}
		this.close();
	}

	onClose() {
		this.contentEl.empty();
		if (!this.submitted) {
			// User cancelled; the onSubmit callback is not invoked.
		}
	}
}
