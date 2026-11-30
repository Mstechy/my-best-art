-- The seller approval workflow uses ON CONFLICT (user_id, role) when it grants
-- the seller role. Keep that write path safe on databases where the original
-- user_roles unique constraint/index was not applied.
--
-- This migration deliberately does not delete duplicate rows. If duplicates
-- exist, it stops with a diagnostic so they can be reviewed before the
-- uniqueness invariant is enforced.

DO $$
DECLARE
  duplicate_roles text;
BEGIN
  SELECT string_agg(format('%s:%s (%s rows)', user_id, role, row_count), ', ' ORDER BY user_id, role)
  INTO duplicate_roles
  FROM (
    SELECT user_id, role, count(*) AS row_count
    FROM public.user_roles
    GROUP BY user_id, role
    HAVING count(*) > 1
  ) AS duplicates;

  IF duplicate_roles IS NOT NULL THEN
    RAISE EXCEPTION
      'Cannot enforce user_roles uniqueness; duplicate (user_id, role) rows found: %',
      duplicate_roles
      USING HINT = 'Review and consolidate duplicate role rows, then rerun this migration.';
  END IF;
END;
$$;

-- A unique index is a valid ON CONFLICT arbiter and is idempotent across
-- environments where the original migration already created the index.
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_roles_user_role_unique
  ON public.user_roles (user_id, role);
