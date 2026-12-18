-- Follow-up: update content_or_image CHECK constraint to include exchange_proposal.
-- Must be a separate migration from the ALTER TYPE ADD VALUE call.

ALTER TABLE messages DROP CONSTRAINT IF EXISTS content_or_image;

ALTER TABLE messages ADD CONSTRAINT content_or_image CHECK (
  (type = 'text'             AND content   IS NOT NULL AND LENGTH(content) > 0)
  OR (type = 'image'         AND image_url IS NOT NULL)
  OR (type = 'exchange_proposal' AND metadata IS NOT NULL)
);
