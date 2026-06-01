import { describe, it, expect } from "vitest";
import { validateSelection } from "./selection";
import { findComments } from "../parser";

function pick(src: string): { text: string; from: number; to: number } {
	const from = src.indexOf("<<");
	const without1 = src.replace("<<", "");
	const to = without1.indexOf(">>");
	const text = without1.replace(">>", "");
	return { text, from, to };
}

describe("validateSelection", () => {
	it("rejects empty selection", () => {
		const r = validateSelection("hello world", 3, 3, []);
		expect(r).toEqual({ ok: false, reason: "empty" });
	});

	it("rejects whitespace-only selection", () => {
		const r = validateSelection("a   b", 1, 4, []);
		expect(r).toEqual({ ok: false, reason: "empty" });
	});

	it("accepts a normal selection in a single paragraph", () => {
		const { text, from, to } = pick("hello <<there>> world");
		expect(validateSelection(text, from, to, [])).toEqual({ ok: true });
	});

	it("rejects selection overlapping an existing comment (partial)", () => {
		const src = `pre <span class="mrc-comment" data-comment="c">word</span> post`;
		const comments = findComments(src);
		// Selection covers "ord</span> p" — partial overlap
		const innerIdx = src.indexOf("word");
		const r = validateSelection(src, innerIdx + 1, innerIdx + 12, comments);
		expect(r).toEqual({ ok: false, reason: "overlap" });
	});

	it("rejects selection fully contained inside an existing comment", () => {
		const src = `pre <span class="mrc-comment" data-comment="c">middle text</span> post`;
		const comments = findComments(src);
		const innerStart = src.indexOf("middle");
		const r = validateSelection(src, innerStart, innerStart + 6, comments);
		expect(r).toEqual({ ok: false, reason: "overlap" });
	});

	it("rejects selection fully containing an existing comment", () => {
		const src = `pre <span class="mrc-comment" data-comment="c">x</span> post`;
		const comments = findComments(src);
		const r = validateSelection(src, 0, src.length, comments);
		expect(r).toEqual({ ok: false, reason: "overlap" });
	});

	it("rejects selection inside fenced code", () => {
		const { text, from, to } = pick("before\n```\nfoo <<bar>> baz\n```\nafter");
		expect(validateSelection(text, from, to, [])).toEqual({
			ok: false,
			reason: "code",
		});
	});

	it("rejects selection inside inline code", () => {
		const { text, from, to } = pick("text `inline <<co>>de` end");
		expect(validateSelection(text, from, to, [])).toEqual({
			ok: false,
			reason: "code",
		});
	});

	it("rejects selection crossing two paragraphs", () => {
		const { text, from, to } = pick("para one <<end\n\nnext>> begins");
		expect(validateSelection(text, from, to, [])).toEqual({
			ok: false,
			reason: "multi-block",
		});
	});
});
