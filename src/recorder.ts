/**
 * MediaRecorder wrapper. See PRD §4.3 and tasks.md T5.1.
 *
 * Push-to-record. Auto-stops at 60s. Mime-type fallback chain:
 *   audio/webm;codecs=opus -> audio/webm -> audio/mp4.
 */

const MIME_CANDIDATES = [
	"audio/webm;codecs=opus",
	"audio/webm",
	"audio/mp4",
];

const AUTO_STOP_MS = 60_000;

export class Recorder {
	private recorder: MediaRecorder | null = null;
	private stream: MediaStream | null = null;
	private chunks: BlobPart[] = [];
	private startTime = 0;
	private tickHandle: number | null = null;
	private autoStopHandle: number | null = null;
	private mimeType = "";
	private onTickCb?: (seconds: number) => void;

	static pickMimeType(): string {
		if (typeof MediaRecorder === "undefined") return "";
		for (const c of MIME_CANDIDATES) {
			if (MediaRecorder.isTypeSupported(c)) return c;
		}
		return "";
	}

	onTick(cb: (seconds: number) => void): void {
		this.onTickCb = cb;
	}

	async start(): Promise<void> {
		this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
		this.mimeType = Recorder.pickMimeType();
		this.recorder = new MediaRecorder(
			this.stream,
			this.mimeType ? { mimeType: this.mimeType } : undefined,
		);
		this.chunks = [];
		this.recorder.ondataavailable = (e) => {
			if (e.data && e.data.size > 0) this.chunks.push(e.data);
		};
		this.startTime = Date.now();
		this.recorder.start();
		this.tickHandle = window.setInterval(() => {
			const sec = Math.floor((Date.now() - this.startTime) / 1000);
			this.onTickCb?.(sec);
		}, 250);
		this.autoStopHandle = window.setTimeout(() => {
			this.stop().catch(() => {
				/* swallow — caller's outer stop() handler reports errors */
			});
		}, AUTO_STOP_MS);
	}

	stop(): Promise<Blob> {
		return new Promise((resolve, reject) => {
			const rec = this.recorder;
			if (!rec) {
				reject(new Error("Recorder not started"));
				return;
			}
			rec.onstop = () => {
				const blob = new Blob(this.chunks, {
					type: this.mimeType || "audio/webm",
				});
				this.cleanup();
				resolve(blob);
			};
			rec.onerror = (e: Event) => {
				this.cleanup();
				reject((e as ErrorEvent).error ?? new Error("Recording error"));
			};
			try {
				if (rec.state !== "inactive") rec.stop();
				else resolve(new Blob(this.chunks, { type: this.mimeType || "audio/webm" }));
			} catch (e) {
				this.cleanup();
				reject(e);
			}
		});
	}

	cancel(): void {
		try {
			if (this.recorder && this.recorder.state !== "inactive") {
				this.recorder.onstop = null;
				this.recorder.stop();
			}
		} catch {
			/* ignore */
		}
		this.cleanup();
	}

	get isRecording(): boolean {
		return this.recorder?.state === "recording";
	}

	private cleanup(): void {
		if (this.tickHandle != null) {
			window.clearInterval(this.tickHandle);
			this.tickHandle = null;
		}
		if (this.autoStopHandle != null) {
			window.clearTimeout(this.autoStopHandle);
			this.autoStopHandle = null;
		}
		if (this.stream) {
			for (const t of this.stream.getTracks()) t.stop();
			this.stream = null;
		}
		this.recorder = null;
	}
}
