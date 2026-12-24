export function ArthaSarvaLogo({
  showWordmark = true,
  compact = false,
}: {
  showWordmark?: boolean;
  compact?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-3">
      <span
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DADCE0] bg-[#F8F9FA]"
        aria-hidden="true"
      >
        <svg
          width={compact ? 18 : 20}
          height={compact ? 18 : 20}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <title>Logo Artha Sarva</title>
          <path
            d="M5 4.5C5 3.67157 5.67157 3 6.5 3H18.5C19.3284 3 20 3.67157 20 4.5V19.5C20 20.3284 19.3284 21 18.5 21H6.5C5.67157 21 5 20.3284 5 19.5V4.5Z"
            stroke="#4285F4"
            strokeWidth="1.8"
          />
          <path d="M8.5 3V21" stroke="#4285F4" strokeWidth="1.8" />
          <path
            d="M11.5 8H16.5"
            stroke="#4285F4"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M11.5 11.5H16.5"
            stroke="#4285F4"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="12" cy="15.5" r="1.1" fill="#4285F4" />
          <circle cx="14.6" cy="15.5" r="1.1" fill="#EA4335" />
          <circle cx="17.2" cy="15.5" r="1.1" fill="#F9AB00" />
          <circle cx="17.2" cy="18" r="1.1" fill="#34A853" />
        </svg>
      </span>
      {showWordmark && (
        <span className="text-[16px] font-semibold leading-6 tracking-tight text-[#1F1F1F]">
          Artha Sarva
        </span>
      )}
    </span>
  );
}
