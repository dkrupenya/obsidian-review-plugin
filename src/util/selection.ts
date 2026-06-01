/**
 * Combined selection validator. See PRD §2.3.
 */

import type { Comment } from "../parser";
import { crossesBlockBoundary, isInsideCode } from "./blocks";

export type ValidationResult =
	| { ok: true }
	| { ok: false; reason: "empty" | "overlap" | "multi-block" | "code" };

export function validateSelection(
	source: string,
	from: number,
	to: number,
	existingComments: Comment[],
): ValidationResult {
	const [lo, hi] = from <= to ? [from, to] : [to, from];

	if (lo >= hi) return { ok: false, reason: "empty" };
	if (source.slice(lo, hi).trim().length === 0) {
		return { ok: false, reason: "empty" };
	}

	for (const c of existingComments) {
		// Half-open ranges intersect iff lo < c.to AND c.from < hi.
		if (lo < c.to && c.from < hi) {
			return { ok: false, reason: "overlap" };
		}
	}

	if (isInsideCode(source, lo, hi) !== null) {
		return { ok: false, reason: "code" };
	}

	if (crossesBlockBoundary(source, lo, hi)) {
		return { ok: false, reason: "multi-block" };
	}

	return { ok: true };
}
