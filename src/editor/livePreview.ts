/**
 * Live-preview decoration. See PRD §4.4 and tasks.md T4.2.
 *
 * Two atomic Decoration.replace ranges hide the opening and closing tags so
 * the cursor cannot land inside them and character-level edits cannot shred
 * them. A Decoration.mark over the inner text adds the highlight class and a
 * native `title` tooltip; the inner text itself remains fully editable.
 *
 * A separate StateField holds a transient "flash" decoration that
 * `navigateToComment` dispatches to draw the user's eye after a scroll.
 */

import {
	Decoration,
	DecorationSet,
	EditorView,
	PluginValue,
	ViewPlugin,
	ViewUpdate,
} from "@codemirror/view";
import { RangeSetBuilder, StateEffect, StateField } from "@codemirror/state";
import { findComments } from "../parser";

function buildDecorations(view: EditorView): {
	all: DecorationSet;
	hidden: DecorationSet;
} {
	const source = view.state.doc.toString();
	const comments = findComments(source);
	const allBuilder = new RangeSetBuilder<Decoration>();
	const hiddenBuilder = new RangeSetBuilder<Decoration>();

	for (const c of comments) {
		const openHide = Decoration.replace({});
		const closeHide = Decoration.replace({});
		const mark = Decoration.mark({
			class: "mrc-comment-highlight",
			attributes: { title: c.comment },
		});
		allBuilder.add(c.from, c.innerFrom, openHide);
		hiddenBuilder.add(c.from, c.innerFrom, openHide);
		allBuilder.add(c.innerFrom, c.innerTo, mark);
		allBuilder.add(c.innerTo, c.to, closeHide);
		hiddenBuilder.add(c.innerTo, c.to, closeHide);
	}
	return { all: allBuilder.finish(), hidden: hiddenBuilder.finish() };
}

interface MrcLivePreviewValue extends PluginValue {
	decorations: DecorationSet;
	hidden: DecorationSet;
}

export const mrcLivePreviewPlugin = ViewPlugin.fromClass(
	class implements MrcLivePreviewValue {
		decorations: DecorationSet;
		hidden: DecorationSet;

		constructor(view: EditorView) {
			const { all, hidden } = buildDecorations(view);
			this.decorations = all;
			this.hidden = hidden;
		}

		update(u: ViewUpdate) {
			if (u.docChanged || u.viewportChanged) {
				const { all, hidden } = buildDecorations(u.view);
				this.decorations = all;
				this.hidden = hidden;
			}
		}
	},
	{
		decorations: (v) => v.decorations,
		provide: (plugin) =>
			EditorView.atomicRanges.of((view) => {
				const v = view.plugin(plugin);
				return v ? v.hidden : Decoration.none;
			}),
	},
);

// --- Flash effect ----------------------------------------------------------

export const flashEffect = StateEffect.define<{ from: number; to: number } | null>();

export const flashField = StateField.define<DecorationSet>({
	create() {
		return Decoration.none;
	},
	update(value, tr) {
		value = value.map(tr.changes);
		for (const e of tr.effects) {
			if (e.is(flashEffect)) {
				if (e.value) {
					value = Decoration.set([
						Decoration.mark({ class: "mrc-flash" }).range(
							e.value.from,
							e.value.to,
						),
					]);
				} else {
					value = Decoration.none;
				}
			}
		}
		return value;
	},
	provide: (f) => EditorView.decorations.from(f),
});

export function flashRange(view: EditorView, from: number, to: number): void {
	view.dispatch({ effects: flashEffect.of({ from, to }) });
	window.setTimeout(() => {
		view.dispatch({ effects: flashEffect.of(null) });
	}, 900);
}
