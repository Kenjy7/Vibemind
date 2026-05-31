import { useEffect, useState } from "react";
import { nanoid } from "nanoid";

import { useAuthStore } from "../store/auth";
import { supabase } from "../lib/supabase";

interface Props {
  onClose: () => void;
}

export function InviteModal({ onClose }: Props) {
  const teamId = useAuthStore((s) => s.currentTeamId);
  const user = useAuthStore((s) => s.user);
  const teamName =
    useAuthStore((s) => s.teams.find((t) => t.id === teamId)?.name) ?? "Team";

  const [generating, setGenerating] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function generate() {
    if (!supabase || !teamId || !user) return;
    setGenerating(true);
    setError(null);
    const token = nanoid(24);
    const { error: err } = await supabase.from("team_invites").insert({
      team_id: teamId,
      email: null,
      invited_by: user.id,
      token,
    });
    if (err) {
      setError(err.message);
      setGenerating(false);
      return;
    }
    setLink(`${window.location.origin}/join?token=${token}`);
    setGenerating(false);
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignored — user can still select manually
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[480px] flex-col overflow-hidden rounded-xl border border-[var(--color-line)] bg-[var(--color-bg-elev)] shadow-2xl"
      >
        <div className="flex items-center border-b border-[var(--color-line-soft)] px-4 py-3">
          <h2 className="m-0 text-sm font-semibold">
            Invite a teammate to {teamName}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto h-7 w-7 rounded-md text-lg text-[var(--color-text-muted)] hover:bg-white/5 hover:text-[var(--color-text)]"
          >
            ×
          </button>
        </div>
        <div className="flex flex-col gap-4 p-4">
          <p className="text-xs leading-relaxed text-[var(--color-text-muted)]">
            Genereer een eenmalige link en deel die (Slack, WhatsApp, email).
            Wie de link opent en inlogt met GitHub wordt automatisch lid van{" "}
            <strong className="text-[var(--color-text)]">{teamName}</strong>.
            Link verloopt na 7 dagen.
          </p>
          {!link ? (
            <button
              type="button"
              disabled={generating || !teamId}
              onClick={generate}
              className="rounded-md bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-[#0a0e14] transition disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generating ? "Generating…" : "Generate invite link"}
            </button>
          ) : (
            <div className="flex flex-col gap-2">
              <span className="text-[11px] uppercase tracking-wider text-[var(--color-text-dim)]">
                Share this link
              </span>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={link}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 rounded-md border border-[var(--color-line)] bg-[var(--color-bg)] px-3 py-2 font-mono text-xs outline-none"
                />
                <button
                  type="button"
                  onClick={copy}
                  className="rounded-md border border-[var(--color-line)] px-3 py-2 text-xs hover:bg-white/5"
                >
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLink(null);
                  setCopied(false);
                }}
                className="text-left text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              >
                Generate another link
              </button>
            </div>
          )}
          {error && (
            <div className="rounded-md border-l-4 border-[var(--color-danger)] bg-[var(--color-danger)]/10 p-3 text-xs text-[#fca5a5]">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
