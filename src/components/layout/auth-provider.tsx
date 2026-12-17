"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/lib/stores/auth-store";

/**
 * Initialises the global auth store and subscribes to Supabase auth changes.
 * Must be rendered inside the root layout so every page has access to the
 * current user without individual getUser() calls.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const setUser = useAuthStore((s) => s.setUser);
  const setLoading = useAuthStore((s) => s.setLoading);

  useEffect(() => {
    const supabase = createClient();

    // Fast path: read session from local storage / cookies (no network request).
    // Used only for UI decisions (nav items); secure operations always call getUser().
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    // Secure validation in background – updates the store if the stored session
    // turns out to be expired or revoked.
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
    });

    // Keep the store in sync with any subsequent sign-in / sign-out events.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, [setUser, setLoading]);

  return <>{children}</>;
}
