// The small mark on something the other person added since you last looked.
export default function NewTag({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block rounded-full bg-warm-500/15 text-warm-700 text-[11px] font-medium px-2 py-0.5 leading-4 ${className}`}
    >
      New
    </span>
  );
}
