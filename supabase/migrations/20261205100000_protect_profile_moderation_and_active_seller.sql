CREATE OR REPLACE FUNCTION public.prevent_profile_moderation_field_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL
    OR auth.role() = 'service_role'
    OR public.has_role(auth.uid(), 'admin'::text) THEN
    RETURN NEW;
  END IF;

  IF NEW.is_banned IS DISTINCT FROM OLD.is_banned
    OR NEW.is_frozen IS DISTINCT FROM OLD.is_frozen
    OR NEW.is_approved IS DISTINCT FROM OLD.is_approved
    OR NEW.is_verified IS DISTINCT FROM OLD.is_verified THEN
    RAISE EXCEPTION 'Only administrators can change account moderation fields';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_moderation_field_changes ON public.profiles;
CREATE TRIGGER trg_prevent_profile_moderation_field_changes
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_moderation_field_changes();

REVOKE ALL ON FUNCTION public.prevent_profile_moderation_field_changes() FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.is_seller_capable(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.has_role(_user_id, 'admin'::text)
    OR (
      public.has_role(_user_id, 'seller'::text)
      AND NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE user_id = _user_id
          AND (is_banned OR is_frozen)
      )
    )
$$;

CREATE OR REPLACE FUNCTION public.prevent_restricted_account_order_creation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF public.has_role(auth.uid(), 'admin'::text) THEN
    RETURN NEW;
  END IF;

  IF NEW.buyer_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Orders can only be created for the authenticated buyer';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE user_id = NEW.seller_id
      AND (is_banned OR is_frozen)
  ) THEN
    RAISE EXCEPTION 'This seller account is restricted from receiving orders';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE user_id = NEW.buyer_id
      AND (is_banned OR is_frozen)
  ) THEN
    RAISE EXCEPTION 'This account is restricted from placing orders';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_restricted_account_order_creation ON public.orders;
CREATE TRIGGER trg_prevent_restricted_account_order_creation
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.prevent_restricted_account_order_creation();

REVOKE ALL ON FUNCTION public.prevent_restricted_account_order_creation() FROM PUBLIC;

NOTIFY pgrst, 'reload schema';
