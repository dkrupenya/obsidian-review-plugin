import { describe, it, expect } from "vitest";
import {
	buildSpan,
	removeAllComments,
	removeComment,
	replaceComment,
} from "./spanOps";
import { findComments } from "../parser";

describe("buildSpan", () => {
	it("emits the canonical form", () => {
		expect(buildSpan("hello", "world")).toBe(
			`<span class="mrc-comment" data-comment="world">hello</span>`,
		);
	});

	it("escapes the comment attribute", () => {
		const out = buildSpan("x", 'has "q" & <\nnl');
		expect(out).toContain('data-comment="has &quot;q&quot; &amp; &lt;&#10;nl"');
	});

	it("escapes inner text", () => {
		const out = buildSpan("2 < 3 & 4", "c");
		expect(out).toContain(">2 &lt; 3 &amp; 4<");
	});

	it("preserves markdown formatting verbatim in inner", () => {
		const out = buildSpan("**bold** [link](url)", "c");
		expect(out).toContain(">**bold** [link](url)<");
	});

	it("appends data-comment-id at the end when provided", () => {
		const out = buildSpan("x", "c", { id: "abc" });
		expect(out).toBe(
			`<span class="mrc-comment" data-comment="c" data-comment-id="abc">x</span>`,
		);
	});

	it("preserves extra attributes between data-comment and data-comment-id", () => {
		const out = buildSpan("x", "c", { id: "abc", extraAttrs: { "data-foo": "bar" } });
		expect(out).toBe(
			`<span class="mrc-comment" data-comment="c" data-foo="bar" data-comment-id="abc">x</span>`,
		);
	});
});

describe("replaceComment", () => {
	it("rewrites a non-canonical span into canonical form", () => {
		const src = `pre <span data-comment="old" class="mrc-comment">inner</span> post`;
		const [c] = findComments(src);
		const out = replaceComment(src, c, "new");
		expect(out).toBe(
			`pre <span class="mrc-comment" data-comment="new">inner</span> post`,
		);
	});

	it("preserves data-comment-id and extra attrs across edit", () => {
		const src = `<span class="mrc-comment" data-comment="o" data-comment-id="k" data-foo="bar">x</span>`;
		const [c] = findComments(src);
		const out = replaceComment(src, c, "new");
		expect(out).toBe(
			`<span class="mrc-comment" data-comment="new" data-foo="bar" data-comment-id="k">x</span>`,
		);
	});
});

describe("removeComment", () => {
	it("leaves the inner text in place", () => {
		const src = `pre <span class="mrc-comment" data-comment="c">middle</span> post`;
		const [c] = findComments(src);
		expect(removeComment(src, c)).toBe("pre middle post");
	});

	it("preserves the original source bytes of the inner (escaped form)", () => {
		const src = `<span class="mrc-comment" data-comment="c">2 &lt; 3</span>`;
		const [c] = findComments(src);
		// removeComment leaves the inner source bytes alone: `2 &lt; 3`.
		// Renderers will turn &lt; back into <.
		expect(removeComment(src, c)).toBe("2 &lt; 3");
	});
});

describe("removeAllComments", () => {
	it("returns the source unchanged when there are no comments", () => {
		const src = "no comments here";
		expect(removeAllComments(src)).toEqual({ output: src, count: 0 });
	});

	it("strips every well-formed span and preserves surrounding text", () => {
		const src =
			'Hello <span class="mrc-comment" data-comment="x">there</span>, ' +
			'this <span class="mrc-comment" data-comment="y">is</span> a test.';
		const { output, count } = removeAllComments(src);
		expect(count).toBe(2);
		expect(output).toBe("Hello there, this is a test.");
	});

	it("preserves inner source bytes verbatim (escaped entities intact)", () => {
		const src = '<span class="mrc-comment" data-comment="c">2 &lt; 3</span>';
		expect(removeAllComments(src).output).toBe("2 &lt; 3");
	});

	it("leaves malformed spans alone", () => {
		const src =
			'before <span class="mrc-comment" data-comment="ok">keep</span> ' +
			"and <span class='mrc-comment' data-comment='nope'>skipped</span>";
		const { output, count } = removeAllComments(src);
		expect(count).toBe(1);
		expect(output).toContain("before keep and");
		expect(output).toContain("<span class='mrc-comment'");
	});
});
