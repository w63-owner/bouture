-- Exchange proposal messages — rich cards in chat
-- Adds exchange_proposal message type + metadata JSONB column

-- ============================================================================
-- 1. Add exchange_proposal to message_type enum
-- ============================================================================

ALTER TYPE message_type ADD VALUE IF NOT EXISTS 'exchange_proposal';

-- ============================================================================
-- 2. Add metadata JSONB column to messages
-- ============================================================================

ALTER TABLE messages ADD COLUMN IF NOT EXISTS metadata JSONB;

-- NOTE: The content_or_image CHECK constraint is updated in the next migration
-- (20260327200000) because ALTER TYPE ADD VALUE cannot be used in the same
-- transaction as a CHECK constraint referencing the new enum value.
