/** Cabeça de boi, usada no lugar da foto e nas telas vazias. */
export function Cabeca({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="currentColor" aria-hidden>
      <path d="M21 17C13 17 8 13 7 5c-4 9-1 18 11 20z" />
      <path d="M43 17c8 0 13-4 14-12 4 9 1 18-11 20z" />
      <path d="M18 26C11 23 5 25 2 30c5 5 11 6 17 3z" />
      <path d="M46 26c7-3 13-1 16 4-5 5-11 6-17 3z" />
      <path
        fillRule="evenodd"
        d="M20 18c7-4 17-4 24 0 3 6 2 12 0 18l-2 11c-1 8-5 12-10 12s-9-4-10-12l-2-11c-2-6-3-12 0-18zm5.500 13a2.500 2.500 0 1 0 0 .1zm13 0a2.500 2.500 0 1 0 0 .1zM28 51a1.800 1.800 0 1 0 0 .1zm8 0a1.800 1.800 0 1 0 0 .1z"
      />
    </svg>
  );
}
