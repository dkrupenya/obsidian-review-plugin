/**
 * Build / replace / remove mrc-comment spans. See PRD §10.2 for the canonical form.
 */

import { findComments, type Comment } from "../parser";
import { escapeAttr, escapeInner } from "./escape";

export interface BuildSpanOpts {
	id?: string;
	extraAttrs?: Record<string, string>;
}

/**
 * Emit the canonical span form:
 *   <span class="mrc-comment" data-comment="...">inner</span>
 * If `id` is provided it goes last as `data-comment-id`. Any extra attributes
 * are emitted between `data-comment` and `data-comment-id` in insertion order.
 * Attribute values in `extraAttrs` are assumed already-escaped (they come from
 * the parser, which preserves raw attribute values).
 */
export function buildSpan(
	selectedText: string,
	commentText: string,
	opts: BuildSpanOpts = {},
): string {
	const parts: string[] = [
		`<span class="mrc-comment" data-comment="${escapeAttr(commentText)}"`,
	];
	if (opts.extraAttrs) {
		for (const [k, v] of Object.entries(opts.extraAttrs)) {
			parts.push(` ${k}="${v}"`);
		}
	}
	if (opts.id !== undefined) {
		parts.push(` data-comment-id="${opts.id}"`);
	}
	parts.push(`>${escapeInner(selectedText)}</span>`);
	return parts.join("");
}

/**
 * Rewrite an existing comment in place, updating its data-comment value and
 * normalizing to the canonical form. The inner text is taken from the existing
 * comment's `text` (already unescaped) and re-escaped. data-comment-id and any
 * other extra attributes are preserved.
 */
export function replaceComment(
	source: string,
	target: Comment,
	newCommentText: string,
): string {
	const replacement = buildSpan(target.text, newCommentText, {
		id: target.id,
		extraAttrs: target.extraAttrs,
	});
	return source.slice(0, target.from) + replacement + source.slice(target.to);
}

/**
 * Remove the span markup, leaving the original inner text behind verbatim.
 */
export function removeComment(source: string, target: Comment): string {
	const innerSource = source.slice(target.innerFrom, target.innerTo);
	return source.slice(0, target.from) + innerSource + source.slice(target.to);
}

/**
 * Strip every well-formed mrc-comment span from the source, leaving the inner
 * text in place. Performs a single left-to-right pass over the parsed comments.
 */
export function removeAllComments(source: string): {
	output: string;
	count: number;
} {
	const comments = findComments(source);
	if (comments.length === 0) return { output: source, count: 0 };
	let out = "";
	let cursor = 0;
	for (const c of comments) {
		out += source.slice(cursor, c.from);
		out += source.slice(c.innerFrom, c.innerTo);
		cursor = c.to;
	}
	out += source.slice(cursor);
	return { output: out, count: comments.length };
}
