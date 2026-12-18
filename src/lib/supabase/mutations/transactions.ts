/**
 * All transaction mutations go through atomic Postgres RPCs.
 * Direct UPDATE on `transactions` is no longer allowed from the client
 * (RLS update policies have been dropped in favour of RPC-level security).
 */
import { createClient } from "../client";

export async function acceptTransaction(transactionId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("accept_transaction", {
    p_transaction_id: transactionId,
  });
  if (error) throw new Error(error.message);
}

export async function rejectTransaction(transactionId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("reject_transaction", {
    p_transaction_id: transactionId,
  });
  if (error) throw new Error(error.message);
}

export async function cancelTransaction(transactionId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("cancel_transaction", {
    p_transaction_id: transactionId,
  });
  if (error) throw new Error(error.message);
}

export async function counterProposeExchange(
  oldTransactionId: string,
  offeredListingId: string,
  message?: string,
): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("counter_propose_exchange", {
    p_old_transaction_id: oldTransactionId,
    p_offered_listing_id: offeredListingId,
    ...(message !== undefined ? { p_message: message } : {}),
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function proposeMeeting(
  transactionId: string,
  place: string,
  meetingAt: Date | null,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("propose_meeting", {
    p_transaction_id: transactionId,
    p_place: place,
    p_meeting_at: meetingAt?.toISOString() ?? new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export interface ConfirmReceiptResult {
  status: string;
  giver_received_at: string | null;
  receiver_received_at: string | null;
}

export async function confirmReceipt(
  transactionId: string,
): Promise<ConfirmReceiptResult> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("confirm_receipt", {
    p_transaction_id: transactionId,
  });
  if (error) throw new Error(error.message);
  return data as unknown as ConfirmReceiptResult;
}

export async function submitReview(
  transactionId: string,
  rating: number,
  tags: string[],
  body?: string,
): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("submit_review", {
    p_transaction_id: transactionId,
    p_rating: rating,
    p_tags: tags,
    ...(body !== undefined ? { p_body: body } : {}),
  });
  if (error) throw new Error(error.message);
  return data as string;
}

/** Legacy shim — kept so code that hasn't migrated yet doesn't blow up at import time. */
export async function updateTransactionStatus(
  _transactionId: string,
  _newStatus: string,
): Promise<void> {
  throw new Error(
    "updateTransactionStatus is deprecated. Use the specific RPC functions instead.",
  );
}
