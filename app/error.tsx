"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main>
      <h2>We couldn’t load the library.</h2>
      <button onClick={reset}>Try again</button>
    </main>
  );
}
