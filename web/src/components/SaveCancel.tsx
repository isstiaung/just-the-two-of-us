'use client';

// The foot of an edit form: what went wrong (if anything), Save and Cancel.
export default function SaveCancel({
  saving,
  error,
  disabled = false,
  onCancel,
}: {
  saving: boolean;
  error: string;
  disabled?: boolean;
  onCancel: () => void;
}) {
  return (
    <>
      {error && (
        <p className="text-sm text-red-500" role="alert">
          {error}
        </p>
      )}
      <div className="flex gap-2 pt-1">
        <button
          type="submit"
          disabled={saving || disabled}
          className="flex-1 py-3 rounded-xl bg-warm-600 text-white font-medium
                     hover:bg-warm-700 disabled:opacity-50 disabled:cursor-not-allowed
                     transition-colors"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className="px-5 py-3 rounded-xl text-gray-500 hover:text-gray-700 transition-colors
                     disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Cancel
        </button>
      </div>
    </>
  );
}
