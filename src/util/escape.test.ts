import { describe, it, expect } from "vitest";
import { escapeAttr, unescapeAttr, escapeInner, unescapeInner } from "./escape";

describe("escapeAttr / unescapeAttr", () => {
	const cases: Array<[string, string]> = [
		['He said "hi"', "He said &quot;hi&quot;"],
		["Tom & Jerry", "Tom &amp; Jerry"],
		["a < b", "a &lt; b"],
		["line1\nline2", "line1&#10;line2"],
		['mix " & < \n end', "mix &quot; &amp; &lt; &#10; end"],
		["plain text", "plain text"],
	];
	for (const [raw, escaped] of cases) {
		it(`escapes ${JSON.stringify(raw)}`, () => {
			expect(escapeAttr(raw)).toBe(escaped);
		});
		it(`round-trips ${JSON.stringify(raw)}`, () => {
			expect(unescapeAttr(escapeAttr(raw))).toBe(raw);
		});
	}

	it("normalizes CRLF and CR to a single newline entity", () => {
		expect(escapeAttr("a\r\nb")).toBe("a&#10;b");
		expect(escapeAttr("a\rb")).toBe("a&#10;b");
	});
});

describe("escapeInner / unescapeInner", () => {
	it("escapes only < and &", () => {
		expect(escapeInner("2 < 3")).toBe("2 &lt; 3");
		expect(escapeInner("Tom & Jerry")).toBe("Tom &amp; Jerry");
	});

	it("leaves markdown formatting verbatim", () => {
		const samples = [
			"**bold** _italic_ `code`",
			"[link](https://x)",
			"[[wikilink]]",
			'"quoted"',
			"single 'quoted'",
			"> blockquote",
			"# heading",
			"a-b+c|d=e~f!g",
		];
		for (const s of samples) {
			expect(escapeInner(s)).toBe(s);
		}
	});

	it("preserves already-encoded named entities", () => {
		expect(escapeInner("already &amp; encoded")).toBe("already &amp; encoded");
		expect(escapeInner("&lt;x&gt;")).toBe("&lt;x&gt;");
		expect(escapeInner("&copy; 2024")).toBe("&copy; 2024");
	});

	it("preserves already-encoded numeric entities", () => {
		expect(escapeInner("nl: &#10; end")).toBe("nl: &#10; end");
		expect(escapeInner("hex: &#x1F;")).toBe("hex: &#x1F;");
	});

	it("escapes a lone & not forming an entity", () => {
		expect(escapeInner("rock & roll")).toBe("rock &amp; roll");
		expect(escapeInner("&notAnEntity")).toBe("&amp;notAnEntity");
		expect(escapeInner("& ")).toBe("&amp; ");
	});

	it("round-trips raw <, >, & through escape/unescape", () => {
		const raw = "2 < 3 > 1 & 4";
		expect(unescapeInner(escapeInner(raw))).toBe(raw);
	});

	it("does NOT round-trip a pre-existing &amp; (documented asymmetry)", () => {
		// PRD §2.1: entities are preserved on write, but unescapeInner converts
		// any &amp; back to & — readers see the rendered form, not the source.
		expect(unescapeInner(escapeInner("already &amp; encoded"))).toBe(
			"already & encoded",
		);
	});
});
