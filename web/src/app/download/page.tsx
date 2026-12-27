'use client';

import { useState } from 'react';
import AppHeader from '@/components/AppHeader';
import { APP_NAME } from '@/lib/appName';
import { backupName, buildBackup, megabytes } from '@/lib/backup';
import { todayIso } from '@/lib/dates';
import { ZipTooBig } from '@/lib/zip';

type State =
  | { step: 'idle' }
  | { step: 'working'; done: number; total: number }
  | { step: 'done'; name: string; size: number; files: number; missing: number }
  | { step: 'failed'; message: string };

export default function DownloadPage() {
  const [state, setState] = useState<State>({ step: 'idle' });

  async function download() {
    setState({ step: 'working', done: 0, total: 0 });
    try {
      const backup = await buildBackup((done, total) => setState({ step: 'working', done, total }));
      const name = backupName(APP_NAME, todayIso());
      // Hand the file to the browser as a normal download.
      const url = URL.createObjectURL(backup.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setState({ step: 'done', name, size: backup.blob.size, files: backup.files, missing: backup.missing.length });
    } catch (e) {
      setState({
        step: 'failed',
        message:
          e instanceof ZipTooBig
            ? 'There is too much to fit in one file.'
            : 'Couldn’t put the copy together just now — nothing was saved. Try again?',
      });
    }
  }

  const working = state.step === 'working';

  return (
    <div className="min-h-screen bg-cream-100">
      <AppHeader active="download" />

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        <div>
          <h1 className="font-serif text-2xl text-gray-800">Download a copy</h1>
          <p className="text-sm text-gray-400 mt-1">Everything the two of you have added, in one file to keep.</p>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
          <ul className="text-sm text-gray-600 space-y-1.5 list-disc pl-5">
            <li>Moments, songs, lists with their stars, comments and dates, as one data file.</li>
            <li>Every photo and voice note, as the files themselves.</li>
            <li>What is in the Trash is left out.</li>
            <li>On a list with hidden stars, what is still hidden from you is left out too.</li>
          </ul>

          <button
            type="button"
            onClick={download}
            disabled={working}
            className="w-full py-3 rounded-xl bg-warm-600 text-white font-medium hover:bg-warm-700
                       disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {working
              ? state.total > 0
                ? `Fetching ${state.done} of ${state.total} photos and voice notes…`
                : 'Gathering everything…'
              : state.step === 'done'
                ? 'Download again'
                : 'Download'}
          </button>

          {state.step === 'done' && (
            <p className="text-sm text-gray-600" role="status">
              Saved as <span className="font-medium break-all">{state.name}</span> ({megabytes(state.size)}), with{' '}
              {state.files === 1 ? '1 photo or voice note' : `${state.files} photos and voice notes`}.
              {state.missing > 0 && (
                <span className="block mt-1 text-warm-700">
                  {state.missing === 1 ? '1 file' : `${state.missing} files`} could not be found and{' '}
                  {state.missing === 1 ? 'is' : 'are'} listed in the data file.
                </span>
              )}
            </p>
          )}
          {state.step === 'failed' && (
            <p className="text-sm text-red-500" role="alert">
              {state.message}
            </p>
          )}
        </div>

        <p className="text-xs text-gray-400">
          The file is put together on this device, so a large collection takes a little while and wants a good
          connection.
        </p>
        <p className="text-xs text-gray-400">
          Have a copy already?{' '}
          <a href="/import" className="underline underline-offset-2 hover:text-gray-600 transition-colors">
            Put it back
          </a>
        </p>
      </main>
    </div>
  );
}
