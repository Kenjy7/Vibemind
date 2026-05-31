import { useEffect, useState } from "react";

// Page rendered at /auth/callback. supabase-js (with detectSessionInUrl: true)
// picks up the code/state from the URL, exchanges it for a session, and the
// onAuthStateChange listener in the auth store flips status to signed-in.
// We just wait briefly then redirect to root.
export function AuthCallback() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const errParam = url.searchParams.get("error_description");
    if (errParam) setError(errParam);

    const t = window.setTimeout(() => {
      window.location.replace("/");
    }, 800);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-[var(--color-bg)] p-6 text-center">
      <div>
        <div className="text-sm text-[var(--color-text-muted)]">
          Vibemind — signing in…
        </div>
        {error && (
          <div className="mt-4 max-w-md rounded-md border-l-4 border-[var(--color-danger)] bg-[var(--color-danger)]/10 p-3 text-xs text-[#fca5a5]">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
