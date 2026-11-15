"use client";

// Replaces the whole document when the root layout itself fails, so it cannot use the app's
// providers or stylesheet: plain elements and inline styles only.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0 }}>
        <main style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 22 }}>Atlas Studio couldn&apos;t start</h1>
          <p>Something went wrong loading the page. Reloading usually fixes it.</p>
          <button onClick={reset} style={{ padding: "10px 18px", borderRadius: 8, border: 0, background: "#5f50c7", color: "#fff", fontSize: 15 }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
