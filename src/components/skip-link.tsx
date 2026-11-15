/** The first thing a keyboard user reaches: a way past the navigation to the page itself. */
export function SkipLink() {
  return (
    <a
      href="#content"
      className="sr-only z-[70] rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
    >
      Skip to content
    </a>
  );
}
