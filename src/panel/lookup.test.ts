import { describe, it, expect } from "vitest";
import { findComments } from "../parser";
import { keyOf, resolve } from "./lookup";

describe("lookup", () => {
	it("identifies a unique comment", () => {
		const src = `<span class="mrc-comment" data-comment="a">x</span> mid <span class="mrc-comment" data-comment="b">y</span>`;
		const cs = findComments(src);
		const k = keyOf(cs, 1);
		expect(k).toEqual({ innerText: "y", commentText: "b", occurrence: 0 });
		const back = resolve(src, k);
		expect(back?.from).toBe(cs[1].from);
	});

	it("distinguishes duplicates by occurrence", () => {
		const src =
			`<span class="mrc-comment" data-comment="c">dup</span> a ` +
			`<span class="mrc-comment" data-comment="c">dup</span> b ` +
			`<span class="mrc-comment" data-comment="c">dup</span>`;
		const cs = findComments(src);
		const k1 = keyOf(cs, 1);
		expect(k1.occurrence).toBe(1);
		const back = resolve(src, k1);
		expect(back?.from).toBe(cs[1].from);
	});

	it("returns null when the comment no longer exists", () => {
		const src = `<span class="mrc-comment" data-comment="a">x</span>`;
		const cs = findComments(src);
		const k = keyOf(cs, 0);
		expect(resolve("nothing here", k)).toBeNull();
	});

	it("returns null when the comment was edited", () => {
		const src = `<span class="mrc-comment" data-comment="old">x</span>`;
		const cs = findComments(src);
		const k = keyOf(cs, 0);
		const after = `<span class="mrc-comment" data-comment="new">x</span>`;
		expect(resolve(after, k)).toBeNull();
	});
});
