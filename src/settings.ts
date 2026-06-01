/**
 * Plugin settings — see PRD §5.
 */

export type WhisperModel =
	| "whisper-1"
	| "gpt-4o-transcribe"
	| "gpt-4o-mini-transcribe";

export interface MrcSettings {
	apiKey: string;
	whisperModel: WhisperModel;
	languageHint: string;
	transcriptionEndpoint: string;
	highlightColor: string;
}

export const DEFAULT_SETTINGS: MrcSettings = {
	apiKey: "",
	whisperModel: "gpt-4o-mini-transcribe",
	languageHint: "",
	transcriptionEndpoint: "https://api.openai.com/v1/audio/transcriptions",
	highlightColor: "#fff3a3",
};

export const WHISPER_MODELS: WhisperModel[] = [
	"whisper-1",
	"gpt-4o-transcribe",
	"gpt-4o-mini-transcribe",
];
