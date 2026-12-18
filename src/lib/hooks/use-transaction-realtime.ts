"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  getTransactionsForConversation,
  getActiveTransactionForConversation,
  type TransactionWithListings,
} from "@/lib/supabase/queries/transactions";

interface UseTransactionRealtimeResult {
  /** All transactions keyed by ID (for resolving bubbles). */
  transactionsMap: Record<string, TransactionWithListings>;
  /** The current active (non-terminal) transaction, if any. */
  activeTransaction: TransactionWithListings | null;
  /** Force re-fetch (e.g. after a mutation). */
  refresh: () => void;
}

export function useTransactionRealtime(
  conversationId: string,
): UseTransactionRealtimeResult {
  const [transactionsMap, setTransactionsMap] = useState<
    Record<string, TransactionWithListings>
  >({});
  const [activeTransaction, setActiveTransaction] =
    useState<TransactionWithListings | null>(null);
  const supabaseRef = useRef(createClient());

  const fetchAll = useCallback(async () => {
    const [map, active] = await Promise.all([
      getTransactionsForConversation(conversationId),
      getActiveTransactionForConversation(conversationId),
    ]);
    setTransactionsMap(map);
    setActiveTransaction(active);
  }, [conversationId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    const supabase = supabaseRef.current;

    const channel = supabase
      .channel(`transactions:${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "transactions",
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => {
          // Re-fetch on any transaction change (INSERT, UPDATE)
          fetchAll();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, fetchAll]);

  return { transactionsMap, activeTransaction, refresh: fetchAll };
}
