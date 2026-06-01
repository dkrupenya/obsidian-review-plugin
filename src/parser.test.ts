import { describe, it, expect } from "vitest";
import { findComments } from "./parser";

describe("findComments", () => {
	it("parses a canonical span", () => {
		const src = `before <span class="mrc-comment" data-comment="hi there">selected</span> after`;
		const cs = findComments(src);
		expect(cs).toHaveLength(1);
		expect(cs[0].text).toBe("selected");
		expect(cs[0].comment).toBe("hi there");
		expect(cs[0].id).toBeUndefined();
		expect(cs[0].extraAttrs).toEqual({});
		expect(src.slice(cs[0].from, cs[0].to)).toBe(
			`<span class="mrc-comment" data-comment="hi there">selected</span>`,
		);
		expect(src.slice(cs[0].innerFrom, cs[0].innerTo)).toBe("selected");
	});

	it("tolerates reordered attributes", () => {
		const src = `<span data-comment="c" class="mrc-comment">x</span>`;
		const cs = findComments(src);
		expect(cs).toHaveLength(1);
		expect(cs[0].text).toBe("x");
	});

	it("tolerates extra classes alongside mrc-comment", () => {
		const src = `<span class="foo mrc-comment bar" data-comment="c">x</span>`;
		const cs = findComments(src);
		expect(cs).toHaveLength(1);
	});

	it("tolerates multi-line opening tag", () => {
		const src = `<span\n  class="mrc-comment"\n  data-comment="multi"\n>inner</span>`;
		const cs = findComments(src);
		expect(cs).toHaveLength(1);
		expect(cs[0].comment).toBe("multi");
	});

	it("is case-insensitive on tag and attribute names", () => {
		const src = `<SPAN CLASS="mrc-comment" DATA-COMMENT="c">x</SPAN>`;
		const cs = findComments(src);
		expect(cs).toHaveLength(1);
		expect(cs[0].comment).toBe("c");
	});

	it("captures data-comment-id and other extra attributes", () => {
		const src = `<span class="mrc-comment" data-comment="c" data-comment-id="abc" data-foo="bar">x</span>`;
		const cs = findComments(src);
		expect(cs).toHaveLength(1);
		expect(cs[0].id).toBe("abc");
		expect(cs[0].extraAttrs).toEqual({ "data-foo": "bar" });
	});

	it("un-escapes data-comment value", () => {
		const src = `<span class="mrc-comment" data-comment="line1&#10;line2 &amp; &quot;q&quot; &lt;">x</span>`;
		const cs = findComments(src);
		expect(cs[0].comment).toBe('line1\nline2 & "q" <');
	});

	it("un-escapes inner text", () => {
		const src = `<span class="mrc-comment" data-comment="c">2 &lt; 3 &amp; ok</span>`;
		const cs = findComments(src);
		expect(cs[0].text).toBe("2 < 3 & ok");
	});

	it("skips spans without mrc-comment class", () => {
		const src = `<span class="other" data-comment="c">x</span>`;
		expect(findComments(src)).toHaveLength(0);
	});

	it("skips spans without data-comment", () => {
		const src = `<span class="mrc-comment">x</span>`;
		expect(findComments(src)).toHaveLength(0);
	});

	it("rejects single-quoted attribute values", () => {
		const src = `<span class='mrc-comment' data-comment='c'>x</span>`;
		expect(findComments(src)).toHaveLength(0);
	});

	it("silently skips malformed (no closing tag)", () => {
		const src = `<span class="mrc-comment" data-comment="c">x`;
		expect(findComments(src)).toHaveLength(0);
	});

	it("silently skips empty inner spans", () => {
		const src = `<span class="mrc-comment" data-comment="c"></span> and <span class="mrc-comment" data-comment="c">   </span>`;
		expect(findComments(src)).toHaveLength(0);
	});

	it("returns comments in document order", () => {
		const src =
			`<span class="mrc-comment" data-comment="a">A</span>` +
			` mid ` +
			`<span class="mrc-comment" data-comment="b">B</span>`;
		const cs = findComments(src);
		expect(cs.map((c) => c.comment)).toEqual(["a", "b"]);
	});

	it("recovers after a malformed opening tag", () => {
		// First span uses single quotes (rejected); parser must still find the
		// well-formed second span.
		const src =
			`<span class='mrc-comment' data-comment='c'>x</span> ` +
			`<span class="mrc-comment" data-comment="ok">y</span>`;
		const cs = findComments(src);
		expect(cs).toHaveLength(1);
		expect(cs[0].comment).toBe("ok");
	});
});
