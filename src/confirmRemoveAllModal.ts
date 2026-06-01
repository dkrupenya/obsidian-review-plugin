import { App, Modal, Setting } from "obsidian";

export interface ConfirmRemoveAllOptions {
	count: number;
	notUndoable: boolean;
	onConfirm: () => void;
}

/**
 * Confirmation modal for the bulk `Remove all comments in current note`
 * command (T7.1 / PRD §4.1 / §4.7).
 */
export class ConfirmRemoveAllModal extends Modal {
	private opts: ConfirmRemoveAllOptions;
	private confirmed = false;

	constructor(app: App, opts: ConfirmRemoveAllOptions) {
		super(app);
		this.opts = opts;
	}

	onOpen() {
		const { contentEl, titleEl } = this;
		titleEl.setText("Remove all comments");
		contentEl.addClass("mrc-confirm-modal");

		const n = this.opts.count;
		const msg = contentEl.createEl("p");
		msg.setText(
			`Remove ${n} ${n === 1 ? "comment" : "comments"} from this note?`,
		);

		if (this.opts.notUndoable) {
			const warn = contentEl.createEl("p", { cls: "mrc-confirm-warning" });
			warn.setText(
				"This file isn't open in an editor; the removal will not be undoable. Open the file first if you want to be able to revert.",
			);
		}

		const row = contentEl.createDiv({ cls: "mrc-modal-buttons" });
		new Setting(row)
			.addButton((b) =>
				b.setButtonText("Cancel").onClick(() => this.close()),
			)
			.addButton((b) =>
				b
					.setButtonText("Remove")
					.setWarning()
					.onClick(() => {
						this.confirmed = true;
						this.close();
					}),
			);
	}

	onClose() {
		this.contentEl.empty();
		if (this.confirmed) this.opts.onConfirm();
	}
}
