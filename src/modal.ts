import { App, Modal, Notice, Setting } from "obsidian";
import { Recorder } from "./recorder";
import {
	ApiError,
	NetworkError,
	NoApiKeyError,
	transcribe,
} from "./whisper";
import type { MrcSettings } from "./settings";

export interface CommentModalOptions {
	selectedText: string;
	initialComment?: string;
	settings: MrcSettings;
	onSubmit: (commentText: string) => void;
}

type MicState = "idle" | "recording" | "transcribing";

/**
 * Comment modal — supports text input and voice dictation (T2.1 + T5.3).
 * Layout per PRD §4.2.
 * Keyboard: Cmd/Ctrl+Enter saves, Esc cancels (with confirm if dirty), Tab cycles.
 */
export class CommentModal extends Modal {
	private opts: CommentModalOptions;
	private textarea!: HTMLTextAreaElement;
	private micButton!: HTMLButtonElement;
	private submitted = false;

	private recorder: Recorder | null = null;
	private micState: MicState = "idle";

	constructor(app: App, opts: CommentModalOptions) {
		super(app);
		this.opts = opts;
	}

	onOpen() {
		const { contentEl, titleEl } = this;
		titleEl.setText(
			this.opts.initialComment !== undefined ? "Edit comment" : "Add comment",
		);
		contentEl.addClass("mrc-comment-modal");

		const preview = contentEl.createEl("blockquote", {
			cls: "mrc-selection-preview",
		});
		preview.setText(this.opts.selectedText);

		this.textarea = contentEl.createEl("textarea", {
			cls: "mrc-comment-textarea",
		});
		this.textarea.rows = 5;
		this.textarea.placeholder = "Write your comment…";
		this.textarea.value = this.opts.initialComment ?? "";

		const micRow = contentEl.createDiv({ cls: "mrc-mic-row" });
		this.micButton = micRow.createEl("button", {
			cls: "mrc-mic-btn",
			attr: { type: "button", "aria-label": "Toggle voice dictation" },
		});
		this.updateMicButton();
		this.micButton.addEventListener("click", (evt) => {
			evt.preventDefault();
			void this.toggleRecording();
		});

		const buttonRow = contentEl.createDiv({ cls: "mrc-modal-buttons" });
		new Setting(buttonRow)
			.addButton((b) =>
				b.setButtonText("Cancel").onClick(() => this.attemptClose()),
			)
			.addButton((b) =>
				b
					.setButtonText("Save")
					.setCta()
					.onClick(() => this.submit()),
			);

		this.textarea.addEventListener("keydown", (evt) => {
			if ((evt.metaKey || evt.ctrlKey) && evt.key === "Enter") {
				evt.preventDefault();
				this.submit();
			}
		});

		this.scope.register([], "Escape", (evt) => {
			evt.preventDefault();
			this.attemptClose();
			return false;
		});

		window.setTimeout(() => this.textarea.focus(), 0);
	}

	private updateMicButton(seconds = 0) {
		const hasKey = !!this.opts.settings.apiKey;
		this.micButton.empty();
		this.micButton.removeClass(
			"mrc-mic-idle",
			"mrc-mic-recording",
			"mrc-mic-transcribing",
		);
		this.micButton.disabled = false;

		if (!hasKey) {
			this.micButton.addClass("mrc-mic-idle");
			this.micButton.setText("🎤");
			this.micButton.title = "Set an OpenAI API key in settings to enable voice dictation.";
			this.micButton.disabled = true;
			return;
		}

		switch (this.micState) {
			case "idle":
				this.micButton.addClass("mrc-mic-idle");
				this.micButton.setText("🎤");
				this.micButton.title = "Start dictation";
				break;
			case "recording":
				this.micButton.addClass("mrc-mic-recording");
				this.micButton.setText(`● ${seconds}s — stop`);
				this.micButton.title = "Stop recording";
				break;
			case "transcribing":
				this.micButton.addClass("mrc-mic-transcribing");
				this.micButton.setText("Transcribing…");
				this.micButton.title = "Transcribing audio";
				this.micButton.disabled = true;
				break;
		}
	}

	private async toggleRecording() {
		if (this.micState === "transcribing") return;
		if (this.micState === "idle") {
			await this.startRecording();
		} else if (this.micState === "recording") {
			await this.stopRecordingAndTranscribe();
		}
	}

	private async startRecording() {
		try {
			this.recorder = new Recorder();
			this.recorder.onTick((s) => this.updateMicButton(s));
			await this.recorder.start();
			this.micState = "recording";
			this.updateMicButton(0);
		} catch (e) {
			this.recorder?.cancel();
			this.recorder = null;
			this.micState = "idle";
			this.updateMicButton();
			const msg = e instanceof Error ? e.message : String(e);
			new Notice(`Could not start recording: ${msg}`);
		}
	}

	private async stopRecordingAndTranscribe() {
		const rec = this.recorder;
		if (!rec) return;
		this.micState = "transcribing";
		this.updateMicButton();
		try {
			const blob = await rec.stop();
			this.recorder = null;
			const text = await transcribe(blob, {
				apiKey: this.opts.settings.apiKey,
				endpointUrl: this.opts.settings.transcriptionEndpoint,
				model: this.opts.settings.whisperModel,
				languageHint: this.opts.settings.languageHint || undefined,
			});
			this.appendTranscript(text);
		} catch (e) {
			if (e instanceof NoApiKeyError) {
				new Notice("No OpenAI API key configured.");
			} else if (e instanceof NetworkError) {
				new Notice(`Transcription network error: ${e.message}`);
			} else if (e instanceof ApiError) {
				new Notice(`Transcription failed (${e.status}): ${e.message}`);
			} else {
				const msg = e instanceof Error ? e.message : String(e);
				new Notice(`Transcription failed: ${msg}`);
			}
		} finally {
			this.recorder = null;
			this.micState = "idle";
			this.updateMicButton();
			this.textarea.focus();
		}
	}

	private appendTranscript(text: string) {
		const trimmed = text.trim();
		if (!trimmed) return;
		const current = this.textarea.value;
		const sep = current.length === 0 ? "" : current.endsWith(" ") ? "" : " ";
		this.textarea.value = current + sep + trimmed;
		this.textarea.selectionStart = this.textarea.selectionEnd =
			this.textarea.value.length;
	}

	private submit() {
		const text = this.textarea.value;
		if (!text.trim()) return;
		this.submitted = true;
		this.opts.onSubmit(text);
		this.close();
	}

	private isDirty(): boolean {
		const initial = this.opts.initialComment ?? "";
		return this.textarea.value !== initial;
	}

	private attemptClose() {
		if (this.isDirty()) {
			const confirm = window.confirm("Discard unsaved comment?");
			if (!confirm) return;
		}
		this.close();
	}

	onClose() {
		this.recorder?.cancel();
		this.recorder = null;
		this.contentEl.empty();
	}
}
