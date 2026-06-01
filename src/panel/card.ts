/**
 * Per-comment card. See PRD §4.5 and tasks.md T3.3 / T3.7.
 *
 * The card stores a `LookupKey` (not raw offsets) so it remains correct after
 * the file is edited. Navigation and mutation routes re-resolve the key just
 * before acting and abort with a notice if it no longer matches.
 */

import type { TFile } from "obsidian";
import type MarkdownReviewCommentsPlugin from "../main";
import type { Comment } from "../parser";
import type { LookupKey } from "./lookup";

export function renderCard(
	plugin: MarkdownReviewCommentsPlugin,
	file: TFile,
	comment: Comment,
	key: LookupKey,
): HTMLElement {
	const card = createDiv({ cls: "mrc-card" });

	const quoteWrap = card.createDiv({ cls: "mrc-card-quote-wrap" });
	const quote = quoteWrap.createDiv({ cls: "mrc-card-quote mrc-clamp" });
	quote.setText(comment.text);

	const bodyWrap = card.createDiv({ cls: "mrc-card-body-wrap" });
	const body = bodyWrap.createDiv({ cls: "mrc-card-body mrc-clamp" });
	body.setText(comment.comment);

	const actions = card.createDiv({ cls: "mrc-card-actions" });
	const editBtn = actions.createEl("button", {
		cls: "mrc-card-btn",
		attr: { "aria-label": "Edit comment", title: "Edit" },
	});
	editBtn.setText("✎");
	const delBtn = actions.createEl("button", {
		cls: "mrc-card-btn",
		attr: { "aria-label": "Delete comment", title: "Delete" },
	});
	delBtn.setText("🗑");

	card.addEventListener("click", (evt) => {
		const target = evt.target as HTMLElement;
		if (target.closest(".mrc-card-btn")) return;
		if (target.closest(".mrc-card-show-more")) return;
		void plugin.navigateToComment(file, key);
	});

	editBtn.addEventListener("click", (evt) => {
		evt.stopPropagation();
		void plugin.editComment(file, key);
	});
	delBtn.addEventListener("click", (evt) => {
		evt.stopPropagation();
		void plugin.deleteComment(file, key);
	});

	window.setTimeout(() => {
		addShowMore(quoteWrap, quote);
		addShowMore(bodyWrap, body);
	}, 0);

	return card;
}

function addShowMore(wrap: HTMLElement, clamped: HTMLElement): void {
	if (clamped.scrollHeight <= clamped.clientHeight + 1) return;
	const btn = wrap.createEl("button", { cls: "mrc-card-show-more" });
	btn.setText("Show more");
	btn.addEventListener("click", (evt) => {
		evt.stopPropagation();
		const expanded = clamped.hasClass("mrc-clamp-off");
		if (expanded) {
			clamped.removeClass("mrc-clamp-off");
			clamped.addClass("mrc-clamp");
			btn.setText("Show more");
		} else {
			clamped.removeClass("mrc-clamp");
			clamped.addClass("mrc-clamp-off");
			btn.setText("Show less");
		}
	});
}
