import { describe, it, expect } from "vitest";
import { crossesBlockBoundary, isInsideCode } from "./blocks";

// Tiny helper: given a string with `<<` and `>>` markers, return cleaned text
// and the offsets where `<<` and `>>` were.
function pick(src: string): { text: string; from: number; to: number } {
	const from = src.indexOf("<<");
	const without1 = src.replace("<<", "");
	const to = without1.indexOf(">>");
	const text = without1.replace(">>", "");
	return { text, from, to };
}

describe("crossesBlockBoundary — single-block accepting cases", () => {
	it("selection within a single list item", () => {
		const { text, from, to } = pick("- item with <<some text>> here");
		expect(crossesBlockBoundary(text, from, to)).toBe(false);
	});

	it("selection within a single blockquote line", () => {
		const { text, from, to } = pick("> quoted <<text portion>> here");
		expect(crossesBlockBoundary(text, from, to)).toBe(false);
	});

	it("selection within a single table cell", () => {
		const { text, from, to } = pick("| col1 | <<cell content>> | col3 |");
		expect(crossesBlockBoundary(text, from, to)).toBe(false);
	});

	it("selection within a callout body line", () => {
		const src = "> [!note]\n> body <<text here>> end";
		const { text, from, to } = pick(src);
		expect(crossesBlockBoundary(text, from, to)).toBe(false);
	});

	it("selection across two lines of the same paragraph", () => {
		const { text, from, to } = pick(
			"This is one <<paragraph that\nwraps onto>> the next line.",
		);
		expect(crossesBlockBoundary(text, from, to)).toBe(false);
	});
});

describe("crossesBlockBoundary — boundary cases", () => {
	it("blank line between paragraphs", () => {
		const { text, from, to } = pick("para one <<end\n\nnext para>> start");
		expect(crossesBlockBoundary(text, from, to)).toBe(true);
	});

	it("heading marker between endpoints", () => {
		const { text, from, to } = pick("text <<one\n# Heading\nmore>> here");
		expect(crossesBlockBoundary(text, from, to)).toBe(true);
	});

	it("fenced-code delimiter between endpoints", () => {
		const { text, from, to } = pick("before <<x\n```\ncode\n```\nafter>> y");
		expect(crossesBlockBoundary(text, from, to)).toBe(true);
	});

	it("two sibling list items", () => {
		const { text, from, to } = pick("- first <<item\n- second>> item");
		expect(crossesBlockBoundary(text, from, to)).toBe(true);
	});

	it("nested list item under same item is OK", () => {
		const { text, from, to } = pick("- first <<item\n  - sub>> bullet");
		expect(crossesBlockBoundary(text, from, to)).toBe(false);
	});

	it("blockquote-to-non-blockquote transition", () => {
		const { text, from, to } = pick("> quote <<line\nplain>> after");
		expect(crossesBlockBoundary(text, from, to)).toBe(true);
	});

	it("table separator line between endpoints", () => {
		// from is inside the header row; to is inside the body row. The
		// separator line in the middle is strictly between, so it counts.
		const { text, from, to } = pick(
			"| h1 | <<h2 |\n|----|\n| a |>> b |",
		);
		expect(crossesBlockBoundary(text, from, to)).toBe(true);
	});

	it("callout start between endpoints", () => {
		const { text, from, to } = pick(
			"text <<here\n> [!warning]\n> body>> end",
		);
		expect(crossesBlockBoundary(text, from, to)).toBe(true);
	});
});

describe("isInsideCode", () => {
	it("rejects inside fenced code", () => {
		const { text, from, to } = pick("before\n```\nfoo <<bar baz>> qux\n```\nafter");
		expect(isInsideCode(text, from, to)).toBe("fenced");
	});

	it("rejects on a fence delimiter line", () => {
		const { text, from, to } = pick("```<<lang>>\ncode\n```");
		expect(isInsideCode(text, from, to)).toBe("fenced");
	});

	it("accepts outside any code", () => {
		const { text, from, to } = pick("just a <<plain>> sentence");
		expect(isInsideCode(text, from, to)).toBeNull();
	});

	it("rejects inside inline code (single line)", () => {
		const { text, from, to } = pick("here is `inline <<co>>de` text");
		expect(isInsideCode(text, from, to)).toBe("inline");
	});

	it("accepts before an inline-code span on the same line", () => {
		const { text, from, to } = pick("text <<before>> `inline code` end");
		expect(isInsideCode(text, from, to)).toBeNull();
	});

	it("accepts after an inline-code span on the same line", () => {
		const { text, from, to } = pick("`code` then <<after>> code");
		expect(isInsideCode(text, from, to)).toBeNull();
	});
});
