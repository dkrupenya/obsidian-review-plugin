/**
 * Whisper / transcription API client. See PRD §4.3 / §5 and tasks.md T5.2.
 *
 * POSTs `multipart/form-data` to the configured endpoint URL verbatim, after
 * stripping a single trailing slash. Surfaces typed errors so callers can show
 * actionable notices.
 */

export class NoApiKeyError extends Error {
	constructor() {
		super("No API key configured.");
		this.name = "NoApiKeyError";
	}
}

export class NetworkError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "NetworkError";
	}
}

export class ApiError extends Error {
	status: number;
	constructor(status: number, message: string) {
		super(message);
		this.name = "ApiError";
		this.status = status;
	}
}

export interface TranscribeOptions {
	apiKey: string;
	endpointUrl: string;
	model: string;
	languageHint?: string;
}

export async function transcribe(
	blob: Blob,
	opts: TranscribeOptions,
): Promise<string> {
	if (!opts.apiKey) throw new NoApiKeyError();
	const url = opts.endpointUrl.replace(/\/$/, "");
	const form = new FormData();
	const ext = blob.type.includes("mp4") ? "mp4" : "webm";
	form.append("file", blob, `audio.${ext}`);
	form.append("model", opts.model);
	if (opts.languageHint) form.append("language", opts.languageHint);
	form.append("response_format", "json");

	let res: Response;
	try {
		res = await fetch(url, {
			method: "POST",
			headers: { Authorization: `Bearer ${opts.apiKey}` },
			body: form,
		});
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e);
		throw new NetworkError(msg);
	}

	if (!res.ok) {
		let body = "";
		try {
			body = await res.text();
		} catch {
			/* ignore */
		}
		throw new ApiError(res.status, body || `HTTP ${res.status}`);
	}

	const data = (await res.json()) as { text?: unknown };
	return typeof data.text === "string" ? data.text : "";
}
