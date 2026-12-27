'use client';

import { useEffect, useRef, useState } from 'react';
import { compressImage } from '@/lib/compressImage';
import { MAX_PHOTOS } from '@/lib/shared';
import { uploadTo } from '@/lib/uploadClip';
import { MAX_RECORDING_SECONDS, canRecord, clock, startRecording, type Recording } from '@/lib/recording';

const inputClass =
  'w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-800 ' +
  'placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-warm-500/30 ' +
  'focus:border-warm-500 transition-all';

type Photo = { file: File; preview: string };

export default function AddMoment({ onAdded }: { onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [voice, setVoice] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  // Cancel during the uploads really cancels: submit() checks this before it
  // posts. Once the post itself is on its way it can't be taken back, so Cancel
  // is switched off for that last moment.
  const cancelled = useRef(false);
  const [committing, setCommitting] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const photoRef = useRef<HTMLInputElement>(null);
  const voiceRef = useRef<HTMLInputElement>(null);

  // Recording a voice note here in the page. `asking` covers the moment the
  // browser is asking for the microphone.
  const recorder = useRef<Recording | null>(null);
  const wanted = useRef(false);
  const [asking, setAsking] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);

  // Something to listen to before sharing: the voice note as it will be sent.
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!voice) {
      setVoiceUrl(null);
      return;
    }
    const url = URL.createObjectURL(voice);
    setVoiceUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [voice]);

  // Count the seconds while recording, and stop by itself at the limit.
  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setSeconds(elapsed);
      if (elapsed >= MAX_RECORDING_SECONDS) recorder.current?.stop();
    }, 250);
    return () => clearInterval(timer);
  }, [recording]);

  // Leaving the page mid-recording lets go of the microphone.
  useEffect(() => {
    return () => {
      wanted.current = false;
      recorder.current?.cancel();
    };
  }, []);

  async function record() {
    setError('');
    setAsking(true);
    wanted.current = true;
    try {
      const started = await startRecording(
        (file) => {
          recorder.current = null;
          setRecording(false);
          // a moment is photos OR a voice note
          photosRef.current.forEach((p) => URL.revokeObjectURL(p.preview));
          setPhotos([]);
          setVoice(file);
        },
        () => {
          recorder.current = null;
          setRecording(false);
          setError('That recording did not work — try again?');
        }
      );
      // Cancelled while the browser was still asking for the microphone.
      if (!wanted.current) {
        started.cancel();
        return;
      }
      recorder.current = started;
      setSeconds(0);
      setRecording(true);
    } catch {
      setError('The microphone is not available here — allow it for this page, or pick an audio file.');
    } finally {
      setAsking(false);
    }
  }

  function stopRecording(keep: boolean) {
    wanted.current = false;
    const current = recorder.current;
    if (!keep) {
      recorder.current = null;
      setRecording(false);
    }
    if (keep) current?.stop();
    else current?.cancel();
  }

  // Release preview URLs when they are no longer shown.
  // Release preview URLs only when the form goes away — the list changes
  // whenever a photo is added, and revoking then would blank the ones still
  // on screen. Individual removals revoke their own URL.
  const photosRef = useRef<Photo[]>([]);
  photosRef.current = photos;
  useEffect(() => {
    return () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.preview));
  }, []);

  function addPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (picked.length === 0) return;
    setVoice(null); // a moment is photos OR a voice note
    setPhotos((prev) => {
      const room = MAX_PHOTOS - prev.length;
      const next = picked.slice(0, room).map((file) => ({
        file,
        preview: URL.createObjectURL(file),
      }));
      return [...prev, ...next];
    });
    e.target.value = '';
  }

  function removePhoto(index: number) {
    setPhotos((prev) => {
      URL.revokeObjectURL(prev[index].preview);
      return prev.filter((_, i) => i !== index);
    });
  }

  function pickVoice(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    photos.forEach((p) => URL.revokeObjectURL(p.preview));
    setPhotos([]);
    setVoice(f);
    e.target.value = '';
  }

  function reset() {
    stopRecording(false);
    setText('');
    photos.forEach((p) => URL.revokeObjectURL(p.preview));
    setPhotos([]);
    setVoice(null);
    setProgress('');
  }

  const hasMedia = photos.length > 0 || !!voice;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text && !hasMedia) return;
    setSaving(true);
    setError('');
    cancelled.current = false;

    try {
      let contentType: 'text' | 'photo' | 'voice' = 'text';
      let mediaKey: string | null = null;
      const mediaKeys: string[] = [];

      if (photos.length > 0) {
        contentType = 'photo';
        // Photos are shrunk in the browser first; only the compressed copy is
        // ever uploaded.
        for (let i = 0; i < photos.length; i++) {
          setProgress(`Uploading photo ${i + 1} of ${photos.length}…`);
          mediaKeys.push(await uploadTo(await compressImage(photos[i].file)));
          if (cancelled.current) return;
        }
        mediaKey = mediaKeys[0];
      } else if (voice) {
        contentType = 'voice';
        setProgress('Uploading voice note…');
        mediaKey = await uploadTo(voice);
      }

      if (cancelled.current) return;
      setCommitting(true);
      const res = await fetch('/api/entries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'noticing',
          contentType,
          // The caption. Empty when the moment is only a photo or a voice note.
          content: text.trim(),
          note: null,
          mediaKey,
          mediaKeys,
        }),
      });
      if (!res.ok) throw new Error('Could not save that — try again?');

      reset();
      setOpen(false);
      onAdded();
    } catch (e) {
      if (cancelled.current) return;
      // Keep everything in the form so nothing is lost; just say what happened.
      setError(e instanceof Error ? e.message : 'Something went wrong — try again?');
    } finally {
      setProgress('');
      setSaving(false);
      setCommitting(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full py-3 rounded-2xl border border-dashed border-warm-500/40
                   text-warm-600 font-medium hover:bg-warm-500/5 transition-colors"
      >
        + Share a moment
      </button>
    );
  }

  // Only asked once the form is open, so always in the browser.
  const recordable = canRecord();

  return (
    <form
      onSubmit={submit}
      className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-3"
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={
          hasMedia
            ? 'A caption (optional)'
            : 'What did you notice? What made you think of them?'
        }
        autoFocus
        rows={3}
        className={`${inputClass} resize-none`}
      />

      {photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p, i) => (
            <div key={p.preview} className="relative aspect-square">
              <img
                src={p.preview}
                alt=""
                className="w-full h-full object-cover rounded-xl"
              />
              <button
                type="button"
                onClick={() => removePhoto(i)}
                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/50 text-white
                           text-xs leading-none flex items-center justify-center"
                title="Remove photo"
                aria-label="Remove photo"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      {recording && (
        <div
          className="flex items-center justify-between gap-3 text-sm bg-cream-50 rounded-xl px-3 py-2"
          role="status"
        >
          <span className="flex items-center gap-2 text-gray-600 tabular-nums">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" aria-hidden />
            Recording {clock(seconds)}
            <span className="text-gray-400">of {clock(MAX_RECORDING_SECONDS)}</span>
          </span>
          <span className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stopRecording(true)}
              className="px-3 py-1.5 rounded-lg bg-warm-600 text-white font-medium hover:bg-warm-700 transition-colors"
            >
              Stop
            </button>
            <button
              type="button"
              onClick={() => stopRecording(false)}
              className="px-2 py-1.5 text-gray-400 hover:text-red-400"
              aria-label="Discard the recording"
              title="Discard"
            >
              ✕
            </button>
          </span>
        </div>
      )}
      {voice && !recording && (
        <div className="bg-cream-50 rounded-xl px-3 py-2 space-y-2">
          <div className="flex items-center justify-between text-sm text-gray-500">
            <span className="truncate">🎙️ {voice.name === 'recording' ? 'Voice note' : voice.name}</span>
            <button
              type="button"
              onClick={() => setVoice(null)}
              className="text-gray-400 hover:text-red-400 ml-3"
              aria-label="Remove voice note"
            >
              ✕
            </button>
          </div>
          {voiceUrl && <audio controls preload="metadata" src={voiceUrl} className="w-full h-10" />}
        </div>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          disabled={photos.length >= MAX_PHOTOS || recording}
          onClick={() => photoRef.current?.click()}
          className="px-4 py-2 rounded-lg text-sm text-gray-600 bg-cream-50
                     border border-gray-200 hover:border-gray-300 transition-colors
                     disabled:opacity-50"
        >
          📷 {photos.length > 0 ? 'Add more' : 'Photos'}
        </button>
        {recordable ? (
          <>
            <button
              type="button"
              disabled={recording || asking}
              onClick={record}
              className="px-4 py-2 rounded-lg text-sm text-gray-600 bg-cream-50
                         border border-gray-200 hover:border-gray-300 transition-colors
                         disabled:opacity-50"
            >
              🎙️ {voice ? 'Record again' : 'Record'}
            </button>
            <button
              type="button"
              disabled={recording || asking}
              onClick={() => voiceRef.current?.click()}
              className="px-2 py-2 text-sm text-gray-400 hover:text-gray-600 underline underline-offset-2
                         transition-colors disabled:opacity-50"
            >
              or pick an audio file
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => voiceRef.current?.click()}
            className="px-4 py-2 rounded-lg text-sm text-gray-600 bg-cream-50
                       border border-gray-200 hover:border-gray-300 transition-colors"
          >
            🎙️ Voice
          </button>
        )}
        {photos.length > 0 && (
          <span className="text-xs text-gray-400">
            {photos.length} of {MAX_PHOTOS}
          </span>
        )}
        <input
          ref={photoRef}
          type="file"
          accept="image/*"
          multiple
          onChange={addPhotos}
          className="hidden"
        />
        <input
          ref={voiceRef}
          type="file"
          accept="audio/*"
          onChange={pickVoice}
          className="hidden"
        />
      </div>

      {error && (
        <p className="text-sm text-red-500" role="alert">
          {error}
        </p>
      )}

      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          disabled={saving || recording || (!text && !hasMedia)}
          className="flex-1 py-3 rounded-xl bg-warm-600 text-white font-medium
                     hover:bg-warm-700 disabled:opacity-50 disabled:cursor-not-allowed
                     transition-colors"
        >
          {saving ? progress || 'Sharing…' : 'Share'}
        </button>
        <button
          type="button"
          disabled={committing}
          onClick={() => {
            cancelled.current = true;
            reset();
            setOpen(false);
          }}
          className="px-5 py-3 rounded-xl text-gray-500 hover:text-gray-700 transition-colors
                     disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
