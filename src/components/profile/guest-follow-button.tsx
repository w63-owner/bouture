"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { AuthGate } from "@/components/auth/auth-gate";

interface GuestFollowButtonProps {
  username: string;
}

/**
 * Shown on public profiles when the visitor is NOT logged in.
 * Opens an AuthGate modal instead of hard-redirecting to /auth/login.
 */
export function GuestFollowButton({ username }: GuestFollowButtonProps) {
  const [authGateOpen, setAuthGateOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAuthGateOpen(true)}
        className="inline-flex items-center gap-2 rounded-btn bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-btn transition-all hover:bg-accent-light active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        Suivre
      </button>

      <AuthGate
        open={authGateOpen}
        onClose={() => setAuthGateOpen(false)}
        action="follow"
        returnTo={`/u/${username}`}
      />
    </>
  );
}
