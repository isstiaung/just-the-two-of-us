// Recording a voice note in the page, with the browser's own recorder.
// Browser only: nothing here is imported by the server.

// Long enough for a voice note, short enough to stay far under the upload cap.
export const MAX_RECORDING_SECONDS = 5 * 60;

// What to ask the recorder for, most widely playable first. An iPhone records
// (and plays) MP4 audio; browsers that cannot make that fall back to WebM/Ogg.
const TYPES = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
];

export function canRecord(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.MediaRecorder !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

// The first type this browser says it can record, or undefined to let it choose.
export function pickRecordingType(isSupported: (type: string) => boolean): string | undefined {
  return TYPES.find((type) => {
    try {
      return isSupported(type);
    } catch {
      return false;
    }
  });
}

// The recorded pieces as one file. It has no extension on purpose: the upload
// route names the stored file from the type ("audio/mp4" → .m4a).
export function recordingFile(chunks: BlobPart[], type: string): File {
  const mime = type.split(';')[0].trim() || 'audio/webm';
  return new File(chunks, 'recording', { type: mime });
}

// 67 → "1:07"
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export type Recording = {
  // Finish and keep it: `onDone` is called with the file.
  stop: () => void;
  // Finish and throw it away.
  cancel: () => void;
};

// Asks for the microphone and starts recording. Rejects when there is no
// microphone or it was refused. `onDone` gets the file once it is stopped;
// `onFailed` is called when the recording came to nothing.
export async function startRecording(onDone: (file: File) => void, onFailed: () => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const release = () => stream.getTracks().forEach((track) => track.stop());

  const type = pickRecordingType((t) => MediaRecorder.isTypeSupported(t));
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  } catch (e) {
    release();
    throw e;
  }

  const chunks: Blob[] = [];
  let keep = true;
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  recorder.onerror = () => {
    keep = false;
    release();
    onFailed();
  };
  recorder.onstop = () => {
    // Letting go of the microphone is what switches the browser's recording
    // light off.
    release();
    if (!keep) return;
    if (chunks.length === 0) onFailed();
    else onDone(recordingFile(chunks, recorder.mimeType || type || ''));
  };
  recorder.start();

  const end = (keepIt: boolean) => {
    keep = keep && keepIt;
    if (recorder.state !== 'inactive') recorder.stop();
    else release();
  };
  return { stop: () => end(true), cancel: () => end(false) };
}
