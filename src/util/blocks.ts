/**
 * Block-boundary and code-context detection for the selection validator.
 * See PRD §2.4 (boundary rules) and §2.3 rule 4 (code rejection).
 */

interface Line {
	start: number; // offset of first character on the line
	end: number; // offset just past the last character (excludes newline)
	content: string;
}

function computeLines(source: string): Line[] {
	const lines: Line[] = [];
	let start = 0;
	for (let i = 0; i < source.length; i++) {
		if (source[i] === "\n") {
			lines.push({ start, end: i, content: source.slice(start, i) });
			start = i + 1;
		}
	}
	lines.push({ start, end: source.length, content: source.slice(start) });
	return lines;
}

function lineIndexAt(lines: Line[], offset: number): number {
	// Binary search: largest i with lines[i].start <= offset.
	let lo = 0,
		hi = lines.length - 1;
	while (lo < hi) {
		const mid = (lo + hi + 1) >>> 1;
		if (lines[mid].start <= offset) lo = mid;
		else hi = mid - 1;
	}
	return lo;
}

function leadingIndent(content: string): number {
	let n = 0;
	for (let i = 0; i < content.length; i++) {
		if (content[i] === " ") n++;
		else if (content[i] === "\t") n += 4;
		else break;
	}
	return n;
}

const FENCED_DELIM = /^[ \t]{0,3}(?:```|~~~)/;
const HEADING = /^[ \t]{0,3}#{1,6}(?:\s|$)/;
const CALLOUT_START = /^[ \t]*>\s*\[![a-zA-Z][a-zA-Z0-9-]*\][-+]?/;
const LIST_ITEM = /^([ \t]*)(?:[-+*]\s+|\d+[.)]\s+)/;
const BLOCKQUOTE_PREFIX = /^[ \t]*>/;
const PIPE_TABLE_LINE = /^[ \t]*\|/;

function isTableSeparator(content: string): boolean {
	const t = content.trim();
	if (!t.includes("|")) return false;
	if (!t.includes("-")) return false;
	return /^[\s|:\-]+$/.test(t);
}

function listItemIndent(content: string): number | null {
	const m = LIST_ITEM.exec(content);
	return m ? leadingIndent(m[1]) : null;
}

export function crossesBlockBoundary(
	source: string,
	from: number,
	to: number,
): boolean {
	if (from >= to) return false;

	const lines = computeLines(source);
	const startIdx = lineIndexAt(lines, from);
	const endIdx = lineIndexAt(lines, to);
	if (startIdx === endIdx) return false;

	const startLine = lines[startIdx];
	const startIndent = leadingIndent(startLine.content);

	for (let i = startIdx + 1; i <= endIdx; i++) {
		const line = lines[i];
		// Marker positions at exactly `from` or `to` don't count. The marker
		// for a line is at its start; only consider lines whose start is
		// strictly inside (from, to). Since i > startIdx we know line.start > from.
		if (line.start >= to) break;

		const content = line.content;
		const trimmed = content.trim();
		const prev = lines[i - 1].content;

		if (trimmed === "") return true;
		if (FENCED_DELIM.test(content)) return true;
		if (HEADING.test(content)) return true;
		if (isTableSeparator(content)) return true;
		if (CALLOUT_START.test(content)) return true;

		const itemIndent = listItemIndent(content);
		if (itemIndent !== null && itemIndent <= startIndent) return true;

		const prevBlockquote = BLOCKQUOTE_PREFIX.test(prev);
		const curBlockquote = BLOCKQUOTE_PREFIX.test(content);
		if (prevBlockquote !== curBlockquote) return true;

		const prevPipe = PIPE_TABLE_LINE.test(prev);
		const curPipe = PIPE_TABLE_LINE.test(content);
		if (prevPipe !== curPipe) return true;
	}

	return false;
}

/**
 * Returns 'fenced' if [from, to] sits inside a fenced code block, 'inline' if
 * inside a backtick-inline span, otherwise null.
 *
 * Fenced detection: walk lines from the top, toggling fenced state on `^[ \t]{0,3}(```|~~~)`
 * delimiter lines. If the line containing `from` is inside a fenced block,
 * return 'fenced' (even if the selection spills past the close — the start is
 * inside a code block, which is enough to reject).
 *
 * Inline detection: on the line containing `from`, count unescaped backticks
 * before `from`. An odd count means we're inside an inline-code span. Same
 * check for `to` on its own line. If either endpoint is inside inline code,
 * return 'inline'.
 */
export function isInsideCode(
	source: string,
	from: number,
	to: number,
): "fenced" | "inline" | null {
	const lines = computeLines(source);
	const startIdx = lineIndexAt(lines, from);
	const endIdx = lineIndexAt(lines, to);

	let fenced = false;
	for (let i = 0; i < startIdx; i++) {
		if (FENCED_DELIM.test(lines[i].content)) fenced = !fenced;
	}
	if (fenced) return "fenced";

	// If the start line itself is a fence delimiter and from is after the
	// delimiter characters, the selection is inside a code line. Either way,
	// commenting on a fence line is rejected.
	if (FENCED_DELIM.test(lines[startIdx].content)) return "fenced";

	// Inline code: count backticks before `from` on the start line; odd means
	// inside an inline-code span.
	const startLine = lines[startIdx];
	const fromCol = from - startLine.start;
	if (countBackticks(startLine.content, 0, fromCol) % 2 === 1) return "inline";

	const endLine = lines[endIdx];
	const toCol = to - endLine.start;
	if (countBackticks(endLine.content, 0, toCol) % 2 === 1) return "inline";

	return null;
}

function countBackticks(s: string, start: number, end: number): number {
	let n = 0;
	for (let i = start; i < end && i < s.length; i++) {
		if (s[i] === "`") n++;
	}
	return n;
}
