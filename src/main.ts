import { Editor, MarkdownView, Notice, Plugin } from "obsidian";
import { findComments } from "./parser";
import { validateSelection } from "./util/selection";
import { buildSpan } from "./util/spanOps";
import { CommentModal } from "./modal";

export default class MarkdownReviewCommentsPlugin extends Plugin {
	async onload() {
		console.log("Markdown Review Comments: loaded");

		this.addCommand({
			id: "add-comment-to-selection",
			name: "Add comment to selection",
			editorCallback: (editor: Editor, view: MarkdownView) =>
				this.handleAddComment(editor, view),
		});
	}

	onunload() {
		console.log("Markdown Review Comments: unloaded");
	}

	private handleAddComment(editor: Editor, _view: MarkdownView) {
		const source = editor.getValue();
		const from = editor.posToOffset(editor.getCursor("from"));
		const to = editor.posToOffset(editor.getCursor("to"));

		const existing = findComments(source);
		const result = validateSelection(source, from, to, existing);

		if (!result.ok) {
			switch (result.reason) {
				case "empty":
					// silent no-op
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

		new CommentModal(this.app, {
			selectedText,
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
			},
		}).open();
	}
}
