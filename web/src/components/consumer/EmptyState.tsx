export default function EmptyState({ message }: { message?: string }) {
  return (
    <div className="text-center py-16 px-4">
      <p className="font-serif text-lg text-gray-400 italic">
        {message || 'Nothing here yet \u2014 good things come to those who wait \uD83D\uDC9B'}
      </p>
    </div>
  );
}
