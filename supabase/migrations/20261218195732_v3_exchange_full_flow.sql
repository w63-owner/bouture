-- V3 : Parcours d'échange complet
-- Contre-proposition, rendez-vous, confirmations symétriques, avis, Realtime

-- ============================================================================
-- 1. Extend enums
-- ============================================================================

ALTER TYPE transaction_status ADD VALUE IF NOT EXISTS 'superseded';
ALTER TYPE message_type       ADD VALUE IF NOT EXISTS 'meeting_proposal';
ALTER TYPE message_type       ADD VALUE IF NOT EXISTS 'transaction_thanks';

-- ============================================================================
-- 2. Extend transactions table
-- ============================================================================

ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS supersedes_transaction_id UUID
    REFERENCES transactions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS meeting_place        TEXT,
  ADD COLUMN IF NOT EXISTS meeting_at           TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS meeting_proposed_by  UUID
    REFERENCES profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS giver_received_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS receiver_received_at TIMESTAMPTZ;

COMMENT ON COLUMN transactions.supersedes_transaction_id IS
  'Pointe vers la transaction précédente remplacée par cette contre-proposition.';
COMMENT ON COLUMN transactions.giver_received_at IS
  'Horodatage de la confirmation de réception de la plante offerte par le donneur (échange uniquement).';
COMMENT ON COLUMN transactions.receiver_received_at IS
  'Horodatage de la confirmation de réception de la plante cible par le receveur.';

CREATE INDEX IF NOT EXISTS idx_transactions_supersedes
  ON transactions(supersedes_transaction_id)
  WHERE supersedes_transaction_id IS NOT NULL;

-- ============================================================================
-- 3. Table transaction_reviews
-- ============================================================================

CREATE TABLE IF NOT EXISTS transaction_reviews (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID        NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  author_id      UUID        NOT NULL REFERENCES profiles(id)     ON DELETE CASCADE,
  rating         SMALLINT    NOT NULL CHECK (rating BETWEEN 1 AND 5),
  tags           TEXT[]      NOT NULL DEFAULT '{}',
  body           TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_review_per_participant UNIQUE (transaction_id, author_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_author      ON transaction_reviews(author_id);
CREATE INDEX IF NOT EXISTS idx_reviews_transaction ON transaction_reviews(transaction_id);

ALTER TABLE transaction_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants can view reviews"
  ON transaction_reviews FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM transactions t
      WHERE t.id = transaction_id
        AND (SELECT auth.uid()) IN (t.giver_id, t.receiver_id)
    )
  );

CREATE POLICY "Participants can submit reviews after completion"
  ON transaction_reviews FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = author_id
    AND EXISTS (
      SELECT 1 FROM transactions t
      WHERE t.id = transaction_id
        AND (SELECT auth.uid()) IN (t.giver_id, t.receiver_id)
        AND t.status = 'completed'
    )
  );

-- ============================================================================
-- 4. Drop old direct-UPDATE RLS policies (replaced by atomic RPCs)
-- ============================================================================

DROP POLICY IF EXISTS "Giver can accept or reject pending transactions"  ON transactions;
DROP POLICY IF EXISTS "Receiver can cancel pending transactions"          ON transactions;
DROP POLICY IF EXISTS "Giver can confirm giving"                         ON transactions;
DROP POLICY IF EXISTS "Receiver can confirm receiving after giver"       ON transactions;

-- ============================================================================
-- 5. Enable Realtime for transactions
-- ============================================================================

ALTER TABLE transactions REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'transactions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE transactions;
  END IF;
END $$;

-- NOTE: The content_or_image CHECK constraint is updated in
-- 20261218195733_v3_message_constraints.sql (separate transaction).

-- ============================================================================
-- 7. Updated handle_transaction_completion trigger
--    Supports both symmetric (exchange) and asymmetric (don) confirmation.
-- ============================================================================

CREATE OR REPLACE FUNCTION handle_transaction_completion()
RETURNS TRIGGER AS $$
DECLARE
  v_listing  RECORD;
  v_offered  RECORD;
  v_complete BOOLEAN;
BEGIN
  -- Auto-derive completed status from receipt timestamps
  IF NEW.status = 'accepted' THEN
    IF NEW.offered_listing_id IS NOT NULL THEN
      -- Exchange: both must confirm receipt
      v_complete := NEW.giver_received_at IS NOT NULL
                AND NEW.receiver_received_at IS NOT NULL;
    ELSE
      -- Don: only receiver confirms receipt
      v_complete := NEW.receiver_received_at IS NOT NULL;
    END IF;

    IF v_complete
       AND (  OLD.giver_received_at    IS DISTINCT FROM NEW.giver_received_at
           OR OLD.receiver_received_at IS DISTINCT FROM NEW.receiver_received_at)
    THEN
      NEW.status := 'completed';
    END IF;
  END IF;

  -- Only run collection / listing logic on the completed transition
  IF NEW.status <> 'completed' OR OLD.status = 'completed' THEN
    RETURN NEW;
  END IF;

  -- Receiver gets listing plant added to their collection
  SELECT species_name, species_id, photos INTO v_listing
    FROM listings WHERE id = NEW.listing_id;

  INSERT INTO plant_library (user_id, species_name, species_id, photos, status, notes)
  VALUES (
    NEW.receiver_id,
    v_listing.species_name,
    v_listing.species_id,
    ARRAY[v_listing.photos[1]],
    'collection',
    'Reçue via échange sur bouture.app'
  )
  ON CONFLICT DO NOTHING;

  UPDATE listings SET is_active = false WHERE id = NEW.listing_id;

  -- For exchanges, giver gets offered listing plant
  IF NEW.offered_listing_id IS NOT NULL THEN
    SELECT species_name, species_id, photos INTO v_offered
      FROM listings WHERE id = NEW.offered_listing_id;

    INSERT INTO plant_library (user_id, species_name, species_id, photos, status, notes)
    VALUES (
      NEW.giver_id,
      v_offered.species_name,
      v_offered.species_id,
      ARRAY[v_offered.photos[1]],
      'collection',
      'Reçue via échange sur bouture.app'
    )
    ON CONFLICT DO NOTHING;

    UPDATE listings SET is_active = false WHERE id = NEW.offered_listing_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- 8. Atomic RPC functions — state machine
-- ============================================================================

-- 8a. Accept (giver only, pending → accepted)
CREATE OR REPLACE FUNCTION accept_transaction(p_transaction_id UUID)
RETURNS VOID AS $$
DECLARE v_tx RECORD;
BEGIN
  SELECT * INTO v_tx FROM transactions WHERE id = p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction introuvable'; END IF;
  IF v_tx.giver_id <> (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Seul le donneur peut accepter cette proposition';
  END IF;
  IF v_tx.status <> 'pending' THEN
    RAISE EXCEPTION 'Cette proposition n''est plus en attente (statut : %)', v_tx.status;
  END IF;
  UPDATE transactions SET status = 'accepted' WHERE id = p_transaction_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
REVOKE EXECUTE ON FUNCTION accept_transaction(UUID) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION accept_transaction(UUID) TO authenticated;

-- 8b. Reject (giver only, pending → rejected)
CREATE OR REPLACE FUNCTION reject_transaction(p_transaction_id UUID)
RETURNS VOID AS $$
DECLARE v_tx RECORD;
BEGIN
  SELECT * INTO v_tx FROM transactions WHERE id = p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction introuvable'; END IF;
  IF v_tx.giver_id <> (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Seul le donneur peut refuser cette proposition';
  END IF;
  IF v_tx.status <> 'pending' THEN
    RAISE EXCEPTION 'Cette proposition n''est plus en attente (statut : %)', v_tx.status;
  END IF;
  UPDATE transactions SET status = 'rejected' WHERE id = p_transaction_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
REVOKE EXECUTE ON FUNCTION reject_transaction(UUID) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION reject_transaction(UUID) TO authenticated;

-- 8c. Cancel (receiver only, pending or accepted → cancelled)
CREATE OR REPLACE FUNCTION cancel_transaction(p_transaction_id UUID)
RETURNS VOID AS $$
DECLARE v_tx RECORD;
BEGIN
  SELECT * INTO v_tx FROM transactions WHERE id = p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction introuvable'; END IF;
  IF v_tx.receiver_id <> (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Seul le proposeur peut annuler cette proposition';
  END IF;
  IF v_tx.status NOT IN ('pending', 'accepted') THEN
    RAISE EXCEPTION 'Impossible d''annuler une transaction dans l''état : %', v_tx.status;
  END IF;
  UPDATE transactions SET status = 'cancelled' WHERE id = p_transaction_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
REVOKE EXECUTE ON FUNCTION cancel_transaction(UUID) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION cancel_transaction(UUID) TO authenticated;

-- 8d. Counter-propose (receiver only, pending or accepted → superseded + new pending)
CREATE OR REPLACE FUNCTION counter_propose_exchange(
  p_old_transaction_id UUID,
  p_offered_listing_id UUID,
  p_message            TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_tx          RECORD;
  v_new_tx_id   UUID;
  v_offered     RECORD;
  v_listing     RECORD;
  v_username    TEXT;
BEGIN
  SELECT t.*, c.id AS conv_id
    INTO v_tx
    FROM transactions t
    LEFT JOIN conversations c ON c.id = t.conversation_id
   WHERE t.id = p_old_transaction_id FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction introuvable'; END IF;

  IF v_tx.receiver_id <> (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Seul le proposeur peut faire une contre-proposition';
  END IF;
  IF v_tx.status NOT IN ('pending', 'accepted') THEN
    RAISE EXCEPTION 'Impossible de contre-proposer dans l''état : %', v_tx.status;
  END IF;

  -- Verify ownership and activity of the offered listing
  PERFORM 1 FROM listings
   WHERE id = p_offered_listing_id
     AND donor_id = (SELECT auth.uid())
     AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Annonce offerte introuvable, inactive ou ne vous appartient pas';
  END IF;

  -- Supersede old transaction
  UPDATE transactions SET status = 'superseded' WHERE id = p_old_transaction_id;

  -- Create new counter-proposal transaction
  INSERT INTO transactions (
    giver_id, receiver_id, listing_id, offered_listing_id,
    conversation_id, status, supersedes_transaction_id
  ) VALUES (
    v_tx.giver_id, v_tx.receiver_id, v_tx.listing_id, p_offered_listing_id,
    v_tx.conversation_id, 'pending', p_old_transaction_id
  ) RETURNING id INTO v_new_tx_id;

  -- Fetch info for chat message
  SELECT species_name, photos INTO v_offered FROM listings WHERE id = p_offered_listing_id;
  SELECT species_name, photos INTO v_listing FROM listings WHERE id = v_tx.listing_id;
  SELECT username        INTO v_username FROM profiles WHERE id = (SELECT auth.uid());

  -- Post exchange_proposal message for the counter-proposal
  INSERT INTO messages (conversation_id, sender_id, type, metadata)
  VALUES (
    v_tx.conversation_id,
    (SELECT auth.uid()),
    'exchange_proposal',
    jsonb_build_object(
      'transaction_id',      v_new_tx_id,
      'proposer_username',   v_username,
      'is_counter_proposal', true,
      'offered_listing', jsonb_build_object(
        'id',           p_offered_listing_id,
        'species_name', v_offered.species_name,
        'photo',        v_offered.photos[1]
      ),
      'requested_listing', jsonb_build_object(
        'id',           v_tx.listing_id,
        'species_name', v_listing.species_name,
        'photo',        v_listing.photos[1]
      )
    )
  );

  RETURN v_new_tx_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
REVOKE EXECUTE ON FUNCTION counter_propose_exchange(UUID, UUID, TEXT) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION counter_propose_exchange(UUID, UUID, TEXT) TO authenticated;

-- 8e. Propose meeting (either participant, accepted only)
CREATE OR REPLACE FUNCTION propose_meeting(
  p_transaction_id UUID,
  p_place          TEXT,
  p_meeting_at     TIMESTAMPTZ
)
RETURNS VOID AS $$
DECLARE
  v_tx       RECORD;
  v_username TEXT;
  v_msg      TEXT;
BEGIN
  SELECT * INTO v_tx FROM transactions WHERE id = p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction introuvable'; END IF;
  IF (SELECT auth.uid()) NOT IN (v_tx.giver_id, v_tx.receiver_id) THEN
    RAISE EXCEPTION 'Vous ne participez pas à cette transaction';
  END IF;
  IF v_tx.status <> 'accepted' THEN
    RAISE EXCEPTION 'Un rendez-vous ne peut être proposé que pour une transaction acceptée';
  END IF;
  IF p_place IS NULL OR TRIM(p_place) = '' THEN
    RAISE EXCEPTION 'Le lieu est requis';
  END IF;

  UPDATE transactions SET
    meeting_place       = TRIM(p_place),
    meeting_at          = p_meeting_at,
    meeting_proposed_by = (SELECT auth.uid())
  WHERE id = p_transaction_id;

  -- Post a meeting_proposal message in the conversation
  SELECT username INTO v_username FROM profiles WHERE id = (SELECT auth.uid());
  v_msg := v_username || ' propose un rendez-vous';

  INSERT INTO messages (conversation_id, sender_id, type, content, metadata)
  VALUES (
    v_tx.conversation_id,
    (SELECT auth.uid()),
    'meeting_proposal',
    v_msg,
    jsonb_build_object(
      'transaction_id', p_transaction_id,
      'place',          TRIM(p_place),
      'meeting_at',     p_meeting_at
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
REVOKE EXECUTE ON FUNCTION propose_meeting(UUID, TEXT, TIMESTAMPTZ) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION propose_meeting(UUID, TEXT, TIMESTAMPTZ) TO authenticated;

-- 8f. Confirm receipt — each participant calls this once
--     For exchange: giver confirms receipt of offered listing, receiver confirms receipt of main listing
--     For don: only receiver calls this
CREATE OR REPLACE FUNCTION confirm_receipt(p_transaction_id UUID)
RETURNS JSONB AS $$
DECLARE
  v_tx   RECORD;
  v_uid  UUID;
  v_now  TIMESTAMPTZ := NOW();
BEGIN
  v_uid := (SELECT auth.uid());
  SELECT * INTO v_tx FROM transactions WHERE id = p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction introuvable'; END IF;
  IF v_uid NOT IN (v_tx.giver_id, v_tx.receiver_id) THEN
    RAISE EXCEPTION 'Vous ne participez pas à cette transaction';
  END IF;
  IF v_tx.status <> 'accepted' THEN
    RAISE EXCEPTION 'La confirmation n''est possible que pour une transaction acceptée (statut : %)', v_tx.status;
  END IF;

  IF v_uid = v_tx.giver_id THEN
    -- Giver confirms they received the offered plant
    IF v_tx.offered_listing_id IS NULL THEN
      RAISE EXCEPTION 'Cette transaction est un don : seul le receveur confirme la réception';
    END IF;
    IF v_tx.giver_received_at IS NOT NULL THEN
      RAISE EXCEPTION 'Vous avez déjà confirmé la réception';
    END IF;
    UPDATE transactions SET giver_received_at = v_now WHERE id = p_transaction_id;
  ELSE
    -- Receiver confirms they received the main listing
    IF v_tx.receiver_received_at IS NOT NULL THEN
      RAISE EXCEPTION 'Vous avez déjà confirmé la réception';
    END IF;
    UPDATE transactions SET receiver_received_at = v_now WHERE id = p_transaction_id;
  END IF;

  -- Re-fetch to return the post-trigger state
  SELECT status, giver_received_at, receiver_received_at
    INTO v_tx
    FROM transactions WHERE id = p_transaction_id;

  RETURN jsonb_build_object(
    'status',               v_tx.status,
    'giver_received_at',    v_tx.giver_received_at,
    'receiver_received_at', v_tx.receiver_received_at
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
REVOKE EXECUTE ON FUNCTION confirm_receipt(UUID) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION confirm_receipt(UUID) TO authenticated;

-- 8g. Submit review (participants only, completed transactions)
CREATE OR REPLACE FUNCTION submit_review(
  p_transaction_id UUID,
  p_rating         SMALLINT,
  p_tags           TEXT[],
  p_body           TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_tx        RECORD;
  v_review_id UUID;
BEGIN
  SELECT * INTO v_tx FROM transactions WHERE id = p_transaction_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaction introuvable'; END IF;
  IF (SELECT auth.uid()) NOT IN (v_tx.giver_id, v_tx.receiver_id) THEN
    RAISE EXCEPTION 'Vous ne participez pas à cette transaction';
  END IF;
  IF v_tx.status <> 'completed' THEN
    RAISE EXCEPTION 'Les avis ne sont possibles que sur des échanges terminés';
  END IF;
  IF p_rating NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'La note doit être entre 1 et 5';
  END IF;

  INSERT INTO transaction_reviews (transaction_id, author_id, rating, tags, body)
  VALUES (p_transaction_id, (SELECT auth.uid()), p_rating, COALESCE(p_tags, '{}'), p_body)
  RETURNING id INTO v_review_id;

  RETURN v_review_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
REVOKE EXECUTE ON FUNCTION submit_review(UUID, SMALLINT, TEXT[], TEXT) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION submit_review(UUID, SMALLINT, TEXT[], TEXT) TO authenticated;

-- NOTE: get_user_conversations is updated in 20261218195733_v3_message_constraints.sql
-- because it references new enum values added above (same transaction restriction).

-- ============================================================================
-- 10. Update notify_transaction_completion for all key transitions
-- ============================================================================

CREATE OR REPLACE FUNCTION notify_transaction_completion()
RETURNS TRIGGER AS $$
DECLARE
  v_type TEXT;
BEGIN
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;

  v_type := CASE NEW.status
    WHEN 'accepted'   THEN 'transaction_accepted'
    WHEN 'rejected'   THEN 'transaction_rejected'
    WHEN 'cancelled'  THEN 'transaction_cancelled'
    WHEN 'completed'  THEN 'transaction_completed'
    ELSE NULL
  END;

  IF v_type IS NULL THEN RETURN NEW; END IF;

  PERFORM net.http_post(
    url     := current_setting('app.settings.edge_function_url', true)
               || '/push-notify',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer '
        || current_setting('app.settings.service_role_key', true)
    ),
    body    := jsonb_build_object(
      'type',           v_type,
      'receiver_id',    NEW.receiver_id,
      'giver_id',       NEW.giver_id,
      'listing_id',     NEW.listing_id,
      'transaction_id', NEW.id
    )
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
