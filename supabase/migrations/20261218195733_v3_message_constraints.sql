-- V3 follow-up: message constraint + get_user_conversations update.
-- Separate transaction required because ALTER TYPE ADD VALUE was in previous migration.

-- 1. Update content_or_image CHECK constraint for new message types.

ALTER TABLE messages DROP CONSTRAINT IF EXISTS content_or_image;

ALTER TABLE messages ADD CONSTRAINT content_or_image CHECK (
  (type = 'text'                 AND content   IS NOT NULL AND LENGTH(content) > 0)
  OR (type = 'image'             AND image_url IS NOT NULL)
  OR (type = 'exchange_proposal' AND metadata  IS NOT NULL)
  OR (type = 'meeting_proposal'  AND metadata  IS NOT NULL)
  OR (type = 'transaction_thanks' AND content  IS NOT NULL AND LENGTH(content) > 0)
);

-- 2. Update get_user_conversations to show proper snippets for all message types.

CREATE OR REPLACE FUNCTION get_user_conversations()
RETURNS TABLE (
  conversation_id      UUID,
  listing_id           UUID,
  listing_species      TEXT,
  listing_photo        TEXT,
  listing_size         listing_size,
  other_user_id        UUID,
  other_username       TEXT,
  other_avatar         TEXT,
  last_message_content TEXT,
  last_message_type    message_type,
  last_message_at      TIMESTAMPTZ,
  unread_count         BIGINT
) LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT
    c.id AS conversation_id,
    c.listing_id,
    l.species_name AS listing_species,
    l.photos[1]    AS listing_photo,
    l.size         AS listing_size,
    CASE WHEN c.participant_a = (SELECT auth.uid())
         THEN c.participant_b ELSE c.participant_a END AS other_user_id,
    p.username     AS other_username,
    p.avatar_url   AS other_avatar,
    CASE lm.type
      WHEN 'exchange_proposal' THEN
        COALESCE((lm.metadata->>'proposer_username') || ' propose un échange',
                 'Proposition d''échange')
      WHEN 'meeting_proposal'   THEN 'Rendez-vous proposé'
      WHEN 'transaction_thanks' THEN lm.content
      ELSE lm.content
    END AS last_message_content,
    lm.type       AS last_message_type,
    lm.created_at AS last_message_at,
    COUNT(um.id)  AS unread_count
  FROM conversations c
  JOIN profiles p ON p.id = (
    CASE WHEN c.participant_a = (SELECT auth.uid())
         THEN c.participant_b ELSE c.participant_a END
  )
  LEFT JOIN listings l ON l.id = c.listing_id
  LEFT JOIN LATERAL (
    SELECT id, type, content, metadata, created_at
      FROM messages
     WHERE conversation_id = c.id
     ORDER BY created_at DESC
     LIMIT 1
  ) lm ON true
  LEFT JOIN messages um ON um.conversation_id = c.id
    AND um.sender_id <> (SELECT auth.uid())
    AND um.status <> 'read'
  WHERE (SELECT auth.uid()) IN (c.participant_a, c.participant_b)
  GROUP BY
    c.id, c.listing_id, c.participant_a, c.participant_b,
    l.species_name, l.photos, l.size,
    p.username, p.avatar_url,
    lm.type, lm.content, lm.metadata, lm.created_at
  ORDER BY lm.created_at DESC NULLS LAST;
$$;
REVOKE EXECUTE ON FUNCTION get_user_conversations() FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION get_user_conversations() TO authenticated;
