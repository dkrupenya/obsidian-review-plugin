/**
 * Settings tab UI. See PRD §5 and tasks.md T6.2.
 */

import { App, PluginSettingTab, Setting } from "obsidian";
import type MarkdownReviewCommentsPlugin from "./main";
import { WHISPER_MODELS } from "./settings";

export class MrcSettingTab extends PluginSettingTab {
	plugin: MarkdownReviewCommentsPlugin;

	constructor(app: App, plugin: MarkdownReviewCommentsPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl("h2", { text: "Markdown Review Comments" });

		const notice = containerEl.createDiv({ cls: "mrc-privacy-notice" });
		notice.createEl("strong", { text: "Privacy notice: " });
		notice.createSpan({
			text:
				"Voice dictation uploads your recorded audio to the transcription endpoint configured below (OpenAI by default). " +
				"Audio leaves your machine when you stop a recording. Comments typed manually are stored locally and never transmitted. " +
				"If you do not want any audio sent off-device, leave the API key empty — the microphone button will stay disabled.",
		});

		new Setting(containerEl)
			.setName("OpenAI API key")
			.setDesc(
				"Stored locally in plugin data. Required for voice dictation; the mic button is disabled when empty.",
			)
			.addText((text) => {
				text.inputEl.type = "password";
				text
					.setPlaceholder("sk-…")
					.setValue(this.plugin.settings.apiKey)
					.onChange(async (v) => {
						this.plugin.settings.apiKey = v;
						await this.plugin.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName("Whisper model")
			.setDesc("Transcription model used by the mic button.")
			.addDropdown((dd) => {
				for (const m of WHISPER_MODELS) dd.addOption(m, m);
				dd.setValue(this.plugin.settings.whisperModel).onChange(async (v) => {
					this.plugin.settings.whisperModel =
						v as (typeof WHISPER_MODELS)[number];
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName("Language hint")
			.setDesc(
				"ISO 639-1 code (e.g. \"en\"). Leave empty for auto-detect. Sent as the `language` form field.",
			)
			.addText((text) =>
				text
					.setPlaceholder("auto-detect")
					.setValue(this.plugin.settings.languageHint)
					.onChange(async (v) => {
						this.plugin.settings.languageHint = v.trim();
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Transcription endpoint URL")
			.setDesc(
				"Full URL the plugin POSTs audio to. Trailing slashes are stripped.",
			)
			.addText((text) =>
				text
					.setPlaceholder("https://api.openai.com/v1/audio/transcriptions")
					.setValue(this.plugin.settings.transcriptionEndpoint)
					.onChange(async (v) => {
						this.plugin.settings.transcriptionEndpoint = v;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Highlight color")
			.setDesc("Background color used to highlight commented text.")
			.addColorPicker((c) =>
				c.setValue(this.plugin.settings.highlightColor).onChange(async (v) => {
					this.plugin.settings.highlightColor = v;
					this.plugin.applyHighlightColor();
					await this.plugin.saveSettings();
				}),
			);
	}
}
