/**
 * Regression check for the T8.3 manual-QA fixture (qa/T8.3-parser-fuzz.md).
 *
 * The fixture's promise to a human tester is that the panel reads exactly
 * 6 well-formed comments and exactly 1 empty-inner span; if the file is
 * edited and accidentally introduces a stray <span> in prose, or if Case 7
 * drifts away from end-of-file and starts pairing with a downstream
 * </span>, this test catches it.
 *
 * Keep this in sync with the "Pass criteria" section of the fixture.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findComments, findEmptyCommentSpans } from "../src/parser";

const FIXTURE_PATH = join(__dirname, "T8.3-parser-fuzz.md");
const source = readFileSync(FIXTURE_PATH, "utf8");
const comments = findComments(source);
const empties = findEmptyCommentSpans(source);

describe("T8.3 parser-fuzz fixture", () => {
	it("yields exactly 6 well-formed comments (the panel header count)", () => {
		expect(comments.map((c) => ({ text: c.text, comment: c.comment }))).toEqual([
			{ text: "brown fox", comment: "canonical" },
			{ text: "reordered attrs", comment: "reordered" },
			{ text: "extra classes", comment: "extra classes" },
			{ text: "multi-line tag", comment: "multi-line tag" },
			{ text: "with id", comment: "with id" },
			{ text: "with foo", comment: "with foo" },
		]);
	});

	it("yields exactly 1 empty-inner span (Case 9, the T4.4 strip target)", () => {
		expect(empties).toHaveLength(1);
	});

	it("preserves data-comment-id on Case 5", () => {
		const c5 = comments.find((c) => c.comment === "with id");
		expect(c5?.id).toBe("abc-123");
	});

	it("captures data-foo on Case 6 as an extra attribute", () => {
		const c6 = comments.find((c) => c.comment === "with foo");
		expect(c6?.extraAttrs).toEqual({ "data-foo": "bar" });
	});

	it("rejects Case 7 (no closing tag) — last well-formed entry is Case 6, not 'no closing'", () => {
		expect(comments.some((c) => c.comment === "no closing")).toBe(false);
	});

	it("rejects Case 8 (single-quoted attributes)", () => {
		expect(comments.some((c) => c.comment === "single quoted")).toBe(false);
	});
});
