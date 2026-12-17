"use client";

import { useState } from "react";
import { useAuth } from "./AuthProvider";

// ログインはできているが、会員確認の記録(member_verifications)がまだ無い人への案内。
// 会員確認はログイン時にだけ行うため、確認の仕組みを入れる前からログインしたままの人や、
// ログイン時にDiscord側の不調で確認できなかった人が該当する。ログインし直せば確認・記録される
export default function MemberCheckNotice() {
  const { user, isVerifiedMember, signOut, signInWithDiscord } = useAuth();
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!user || isVerifiedMember !== false || dismissed) return null;

  const handleRelogin = async () => {
    setBusy(true);
    await signOut();
    await signInWithDiscord();
  };

  return (
    <div className="fixed inset-x-0 top-40 z-[2000] flex justify-center px-4">
      <div
        className="flex max-w-md items-center gap-3 rounded-3xl border border-ink/5 bg-cream/95 px-5 py-3 shadow-[0_12px_48px_-12px_rgba(58,51,44,0.4)] backdrop-blur-md"
        role="alert"
      >
        <span className="text-sm text-ink">
          村民の確認がまだ済んでいないため、地図の情報を表示できません。お手数ですが、ログインし直してください。
        </span>
        <button
          type="button"
          onClick={handleRelogin}
          disabled={busy}
          className="shrink-0 rounded-full bg-teal px-3 py-1.5 text-xs font-semibold text-cream transition hover:bg-teal-dark disabled:opacity-50"
        >
          ログインし直す
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="閉じる"
          className="shrink-0 text-ink-soft transition hover:text-ink"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </div>
  );
}
