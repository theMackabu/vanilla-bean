// The brand mark, written as ordinary inline SVG.
export function Mark({ class: className = "size-5" }) {
  return (
    <svg viewBox="0 0 24 24" class={className} fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
      <ellipse cx="12" cy="12" rx="6.5" ry="9.5" transform="rotate(35 12 12)" />
      <path d="M7.5 17.500c4-2.500 1.500-8 9-11" />
    </svg>
  );
}
