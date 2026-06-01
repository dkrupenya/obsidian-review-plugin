/**
 * Reading-mode post-processor. See PRD §4.4 and tasks.md T4.1.
 */

import { MarkdownPostProcessor } from "obsidian";
import { unescapeAttr } from "../util/escape";

export const readingModePostProcessor: MarkdownPostProcessor = (el) => {
	const spans = el.querySelectorAll("span.mrc-comment");
	for (let i = 0; i < spans.length; i++) {
		const span = spans[i] as HTMLElement;
		span.addClass("mrc-comment-highlight");
		const raw = span.getAttribute("data-comment") ?? "";
		span.setAttribute("title", unescapeAttr(raw));
		span.setAttribute("role", "note");
	}
};
