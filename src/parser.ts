/**
 * Lenient parser for mrc-comment spans. See PRD §10.1.
 *
 * Accepts any <span> whose class list contains the token `mrc-comment` and
 * which carries a double-quoted `data-comment` attribute. Tolerates attribute
 * reordering, extra classes, extra data-* attributes, and whitespace/newlines
 * inside the opening tag. Single-quoted values, malformed tags, and empty
 * inner text are silently skipped.
 */

import { unescapeAttr, unescapeInner } from "./util/escape";

export interface Comment {
	/** Source offset of the opening `<`. */
	from: number;
	/** Source offset just after the closing `>` of `</span>`. */
	to: number;
	/** Source offset just after the opening tag's `>`. */
	innerFrom: number;
	/** Source offset of the `<` in `</span>`. */
	innerTo: number;
	/** Unescaped inner text. */
	text: string;
	/** Unescaped data-comment value. */
	comment: string;
	/** Verbatim data-comment-id value, if present. */
	id?: string;
	/** Any other attributes encountered, with their raw (escaped) values. */
	extraAttrs: Record<string, string>;
}

const OPEN_SPAN = /<span\b/gi;
const CLOSE_SPAN = /<\/span\s*>/gi;
const ATTR_NAME = /^[a-zA-Z_][a-zA-Z0-9_-]*/;

interface ParsedTag {
	end: number;
	attrs: Record<string, string>;
}

function isSpace(ch: string): boolean {
	return ch === " " || ch === "\t" || ch === "\n" || ch === "\r";
}

function parseOpeningTag(source: string, start: number): ParsedTag | null {
	// Caller has already matched /<span\b/i at `start`.
	let i = start + "<span".length;
	const attrs: Record<string, string> = {};

	while (i < source.length) {
		while (i < source.length && isSpace(source[i])) i++;
		if (i >= source.length) return null;

		const ch = source[i];
		if (ch === ">") {
			return { end: i + 1, attrs };
		}
		if (ch === "/" || ch === "<") {
			// Self-closing or unexpected token — bail out.
			return null;
		}

		const nameMatch = ATTR_NAME.exec(source.slice(i));
		if (!nameMatch) return null;
		const attrName = nameMatch[0].toLowerCase();
		i += nameMatch[0].length;

		while (i < source.length && isSpace(source[i])) i++;
		if (source[i] !== "=") {
			// Value-less attribute: keep an empty string.
			attrs[attrName] = "";
			continue;
		}
		i++;
		while (i < source.length && isSpace(source[i])) i++;
		// Single-quoted values are explicitly unsupported (PRD §10.1).
		if (source[i] !== '"') return null;
		i++;
		const valueStart = i;
		while (i < source.length && source[i] !== '"') i++;
		if (i >= source.length) return null;
		attrs[attrName] = source.slice(valueStart, i);
		i++;
	}
	return null;
}

interface SpanLocation {
	from: number;
	to: number;
	innerFrom: number;
	innerTo: number;
	innerRaw: string;
	attrs: Record<string, string>;
}

function findAllSpans(source: string): SpanLocation[] {
	const results: SpanLocation[] = [];
	OPEN_SPAN.lastIndex = 0;
	let match: RegExpExecArray | null;

	while ((match = OPEN_SPAN.exec(source)) !== null) {
		const tagStart = match.index;
		const parsed = parseOpeningTag(source, tagStart);
		if (!parsed) {
			OPEN_SPAN.lastIndex = tagStart + 1;
			continue;
		}
		const { end: openEnd, attrs } = parsed;

		const cls = attrs["class"] ?? "";
		const classTokens = cls.split(/\s+/).filter(Boolean);
		if (!classTokens.includes("mrc-comment")) {
			OPEN_SPAN.lastIndex = openEnd;
			continue;
		}
		if (!("data-comment" in attrs)) {
			OPEN_SPAN.lastIndex = openEnd;
			continue;
		}

		CLOSE_SPAN.lastIndex = openEnd;
		const closeMatch = CLOSE_SPAN.exec(source);
		if (!closeMatch) {
			OPEN_SPAN.lastIndex = openEnd;
			continue;
		}

		const innerFrom = openEnd;
		const innerTo = closeMatch.index;
		const innerRaw = source.slice(innerFrom, innerTo);

		results.push({
			from: tagStart,
			to: closeMatch.index + closeMatch[0].length,
			innerFrom,
			innerTo,
			innerRaw,
			attrs,
		});

		OPEN_SPAN.lastIndex = closeMatch.index + closeMatch[0].length;
	}

	return results;
}

export function findComments(source: string): Comment[] {
	const results: Comment[] = [];
	for (const s of findAllSpans(source)) {
		if (s.innerRaw.trim().length === 0) continue;
		const id = "data-comment-id" in s.attrs ? s.attrs["data-comment-id"] : undefined;
		const extraAttrs: Record<string, string> = {};
		for (const [k, v] of Object.entries(s.attrs)) {
			if (k === "class" || k === "data-comment" || k === "data-comment-id") continue;
			extraAttrs[k] = v;
		}
		results.push({
			from: s.from,
			to: s.to,
			innerFrom: s.innerFrom,
			innerTo: s.innerTo,
			text: unescapeInner(s.innerRaw),
			comment: unescapeAttr(s.attrs["data-comment"]),
			id,
			extraAttrs,
		});
	}
	return results;
}

/**
 * Find well-formed mrc-comment spans whose inner text is empty or whitespace.
 * These are eligible for stripping (PRD §7 / T4.4).
 */
export function findEmptyCommentSpans(
	source: string,
): { from: number; to: number }[] {
	return findAllSpans(source)
		.filter((s) => s.innerRaw.trim().length === 0)
		.map((s) => ({ from: s.from, to: s.to }));
}
