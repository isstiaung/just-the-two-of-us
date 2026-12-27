import { describe, it, expect } from 'vitest';
import { clock, pickRecordingType, recordingFile, MAX_RECORDING_SECONDS } from '@/lib/recording';

describe('recording a voice note', () => {
  it('asks for the most widely playable type the browser can make', () => {
    expect(pickRecordingType(() => true)).toBe('audio/mp4;codecs=mp4a.40.2');
    expect(pickRecordingType((t) => t.startsWith('audio/webm'))).toBe('audio/webm;codecs=opus');
    expect(pickRecordingType((t) => t === 'audio/mp4')).toBe('audio/mp4');
    // Nothing it knows: the browser is left to choose.
    expect(pickRecordingType(() => false)).toBeUndefined();
    expect(
      pickRecordingType(() => {
        throw new Error('not here');
      })
    ).toBeUndefined();
  });

  it('makes a file the upload route can name from its type', async () => {
    const file = recordingFile(['ab', 'cd'], 'audio/webm;codecs=opus');
    expect(file.name).toBe('recording');
    expect(file.type).toBe('audio/webm');
    expect(file.size).toBe(4);
    expect(recordingFile(['x'], 'audio/mp4').type).toBe('audio/mp4');
    expect(recordingFile(['x'], '').type).toBe('audio/webm');
  });

  it('shows the time as minutes and seconds', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(7)).toBe('0:07');
    expect(clock(67.9)).toBe('1:07');
    expect(clock(MAX_RECORDING_SECONDS)).toBe('5:00');
    expect(clock(-3)).toBe('0:00');
  });
});
