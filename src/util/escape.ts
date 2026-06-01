/**
 * Escape helpers for the mrc-comment span.
 *
 * Two contexts:
 *   - `escapeAttr` / `unescapeAttr` operate on the `data-comment` attribute value.
 *     Escapes `"`, `&`, `<`, and newline.
 *   - `escapeInner` / `unescapeInner` operate on the selected text inside the span.
 *     Escapes only `<` and `&`, and preserves already-encoded entities so we never
 *     double-escape user-written `&amp;`, `&#10;`, `&copy;` etc.
 *
 * See PRD §2.1 for the rules.
 */

const ENTITY_AFTER_AMP = /^(?:[a-zA-Z][a-zA-Z0-9]*|#[0-9]+|#[xX][0-9a-fA-F]+);/;

export function escapeAttr(s: string): string {
	let out = "";
	for (let i = 0; i < s.length; i++) {
		const ch = s.charCodeAt(i);
		switch (ch) {
			case 38: // &
				out += "&amp;";
				break;
			case 60: // <
				out += "&lt;";
				break;
			case 34: // "
				out += "&quot;";
				break;
			case 10: // \n
				out += "&#10;";
				break;
			case 13: // \r — normalize CR / CRLF to a single newline entity
				out += "&#10;";
				if (s.charCodeAt(i + 1) === 10) i++;
				break;
			default:
				out += s[i];
		}
	}
	return out;
}

export function unescapeAttr(s: string): string {
	return s.replace(/&(amp|lt|quot|#10);/g, (_m, name) => {
		switch (name) {
			case "amp":
				return "&";
			case "lt":
				return "<";
			case "quot":
				return '"';
			case "#10":
				return "\n";
			default:
				return _m;
		}
	});
}

export function escapeInner(s: string): string {
	let out = "";
	for (let i = 0; i < s.length; i++) {
		const ch = s.charCodeAt(i);
		if (ch === 60) {
			out += "&lt;";
		} else if (ch === 38) {
			// Preserve already-encoded entities: &amp;, &lt;, &#10;, &copy;, etc.
			const rest = s.slice(i + 1);
			if (ENTITY_AFTER_AMP.test(rest)) {
				out += "&";
			} else {
				out += "&amp;";
			}
		} else {
			out += s[i];
		}
	}
	return out;
}

export function unescapeInner(s: string): string {
	return s.replace(/&(amp|lt);/g, (_m, name) => (name === "amp" ? "&" : "<"));
}
