-- CREATE OR REPLACE cannot change a function's input signature. The v2
-- migration added p_species_id, so PostgreSQL kept the original overload.
-- PostgREST cannot resolve calls when optional parameters make both match.
DROP FUNCTION IF EXISTS public.get_listings_in_bounds(
  DOUBLE PRECISION,
  DOUBLE PRECISION,
  DOUBLE PRECISION,
  DOUBLE PRECISION,
  TEXT[],
  public.listing_size[],
  DOUBLE PRECISION,
  DOUBLE PRECISION,
  DOUBLE PRECISION
);
