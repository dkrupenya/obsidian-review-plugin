/**
 * Lookup keys for re-identifying a comment after the document may have changed.
 * See PRD §7 and tasks.md T3.10.
 *
 * A key is the tuple `(innerText, commentText, occurrence)`, where `occurrence`
 * is the 0-based index among comments sharing the same `(innerText, commentText)`
 * pair in document order at render time. Resolving a key against the current
 * source returns the comment in the same slot, or `null` if it has been
 * mutated or removed.
 */

import { findComments } from "../parser";
import type { Comment } from "../parser";

export interface LookupKey {
	innerText: string;
	commentText: string;
	occurrence: number;
}

export function keyOf(parsed: Comment[], index: number): LookupKey {
	const c = parsed[index];
	let occurrence = 0;
	for (let i = 0; i < index; i++) {
		if (parsed[i].text === c.text && parsed[i].comment === c.comment) {
			occurrence++;
		}
	}
	return { innerText: c.text, commentText: c.comment, occurrence };
}

export function resolve(
	currentSource: string,
	key: LookupKey,
): Comment | null {
	const matches = findComments(currentSource).filter(
		(c) => c.text === key.innerText && c.comment === key.commentText,
	);
	return matches[key.occurrence] ?? null;
}

export function keysEqual(a: LookupKey, b: LookupKey): boolean {
	return (
		a.innerText === b.innerText &&
		a.commentText === b.commentText &&
		a.occurrence === b.occurrence
	);
}
