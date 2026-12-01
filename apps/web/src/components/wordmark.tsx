export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap font-display text-[19px] font-bold tracking-tight text-ink ${className}`}
    >
      listen<span className="text-accent">-</span>fire
      <svg
        viewBox="0 0 13.2 22.2"
        aria-hidden="true"
        style={{ width: ".37em", height: ".62em", marginLeft: ".24em" }}
      >
        <path
          d="M2.1 2.1 L11.1 11.1 L2.1 20.1"
          stroke="currentColor"
          strokeWidth="4.2"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
