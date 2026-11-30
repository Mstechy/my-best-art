-- Seller acquisition and approval workflow.
-- This is additive: existing buyer/seller roles, stores and products remain
-- unchanged. A user still becomes a seller only through an admin-controlled
-- approval action.

CREATE TABLE IF NOT EXISTS public.seller_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  business_name text NOT NULL CHECK (char_length(btrim(business_name)) BETWEEN 2 AND 120),
  business_description text NOT NULL CHECK (char_length(btrim(business_description)) BETWEEN 20 AND 1000),
  phone text NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 7 AND 40),
  location text NOT NULL CHECK (char_length(btrim(location)) BETWEEN 2 AND 160),
  category_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  logo_url text,
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'under_review', 'more_info_required', 'approved', 'rejected', 'suspended')),
  review_note text CHECK (review_note IS NULL OR char_length(review_note) <= 2000),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS seller_applications_status_created_idx
  ON public.seller_applications (status, created_at DESC);

ALTER TABLE public.seller_applications ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.seller_applications TO authenticated;
GRANT ALL ON public.seller_applications TO service_role;

DROP POLICY IF EXISTS "Applicants read their own seller application" ON public.seller_applications;
CREATE POLICY "Applicants read their own seller application"
  ON public.seller_applications FOR SELECT TO authenticated
  USING (applicant_id = auth.uid());

DROP POLICY IF EXISTS "Admins read seller applications" ON public.seller_applications;
CREATE POLICY "Admins read seller applications"
  ON public.seller_applications FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::text));

DROP TRIGGER IF EXISTS trg_seller_applications_updated ON public.seller_applications;
CREATE TRIGGER trg_seller_applications_updated
  BEFORE UPDATE ON public.seller_applications
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.submit_seller_application(
  _business_name text,
  _business_description text,
  _phone text,
  _location text,
  _category_ids uuid[] DEFAULT '{}'::uuid[],
  _logo_url text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_application_id uuid;
  v_existing_status text;
  v_business_name text := btrim(COALESCE(_business_name, ''));
  v_business_description text := btrim(COALESCE(_business_description, ''));
  v_phone text := btrim(COALESCE(_phone, ''));
  v_location text := btrim(COALESCE(_location, ''));
  v_logo_url text := NULLIF(btrim(COALESCE(_logo_url, '')), '');
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF char_length(v_business_name) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'Business name must be between 2 and 120 characters';
  END IF;
  IF char_length(v_business_description) NOT BETWEEN 20 AND 1000 THEN
    RAISE EXCEPTION 'Business description must be between 20 and 1000 characters';
  END IF;
  IF char_length(v_phone) NOT BETWEEN 7 AND 40 THEN
    RAISE EXCEPTION 'Enter a valid business phone number';
  END IF;
  IF char_length(v_location) NOT BETWEEN 2 AND 160 THEN
    RAISE EXCEPTION 'Business location must be between 2 and 160 characters';
  END IF;

  SELECT status INTO v_existing_status
  FROM public.seller_applications
  WHERE applicant_id = v_user_id
  FOR UPDATE;

  IF v_existing_status IN ('submitted', 'under_review', 'approved', 'suspended') THEN
    RAISE EXCEPTION 'Your seller application is already %', replace(v_existing_status, '_', ' ');
  END IF;

  INSERT INTO public.seller_applications (
    applicant_id, business_name, business_description, phone, location,
    category_ids, logo_url, status, review_note, reviewed_by, reviewed_at
  )
  VALUES (
    v_user_id, v_business_name, v_business_description, v_phone, v_location,
    COALESCE(_category_ids, '{}'::uuid[]), v_logo_url, 'submitted', NULL, NULL, NULL
  )
  ON CONFLICT (applicant_id) DO UPDATE SET
    business_name = EXCLUDED.business_name,
    business_description = EXCLUDED.business_description,
    phone = EXCLUDED.phone,
    location = EXCLUDED.location,
    category_ids = EXCLUDED.category_ids,
    logo_url = EXCLUDED.logo_url,
    status = 'submitted',
    review_note = NULL,
    reviewed_by = NULL,
    reviewed_at = NULL,
    updated_at = now()
  RETURNING id INTO v_application_id;

  INSERT INTO public.system_alerts (level, source, message, metadata)
  VALUES (
    'info',
    'seller_application',
    'Seller application awaiting review',
    jsonb_build_object(
      'application_id', v_application_id,
      'user_id', v_user_id,
      'business_name', v_business_name
    )
  );

  RETURN v_application_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_review_seller_application(
  _application_id uuid,
  _status text,
  _review_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_app public.seller_applications%ROWTYPE;
  v_note text := NULLIF(btrim(COALESCE(_review_note, '')), '');
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::text) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF _status NOT IN ('under_review', 'more_info_required', 'approved', 'rejected', 'suspended') THEN
    RAISE EXCEPTION 'Unsupported seller application status';
  END IF;

  IF v_note IS NOT NULL AND char_length(v_note) > 2000 THEN
    RAISE EXCEPTION 'Review note must be 2000 characters or fewer';
  END IF;

  SELECT * INTO v_app
  FROM public.seller_applications
  WHERE id = _application_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Seller application not found';
  END IF;

  UPDATE public.seller_applications
  SET status = _status,
      review_note = v_note,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
  WHERE id = _application_id;

  IF _status = 'approved' THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (v_app.applicant_id, 'seller'::text)
    ON CONFLICT (user_id, role) DO NOTHING;

    UPDATE public.profiles
    SET is_approved = true, is_verified = true, updated_at = now()
    WHERE user_id = v_app.applicant_id;

    INSERT INTO public.seller_stores (seller_id, logo_url, bio)
    VALUES (v_app.applicant_id, v_app.logo_url, left(v_app.business_description, 300))
    ON CONFLICT (seller_id) DO UPDATE SET
      logo_url = COALESCE(public.seller_stores.logo_url, EXCLUDED.logo_url),
      bio = COALESCE(public.seller_stores.bio, EXCLUDED.bio),
      updated_at = now();
  ELSIF _status = 'suspended' THEN
    UPDATE public.profiles
    SET is_approved = false, updated_at = now()
    WHERE user_id = v_app.applicant_id;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (
    v_app.applicant_id,
    'seller_application',
    'Seller application updated',
    format('Your seller application is now %s.%s',
      replace(_status, '_', ' '),
      CASE WHEN v_note IS NULL THEN '' ELSE ' Review note: ' || v_note END),
    '/seller/onboarding'
  );

  UPDATE public.system_alerts
  SET resolved = true, resolved_by = auth.uid(), resolved_at = now()
  WHERE resolved = false
    AND source = 'seller_application'
    AND metadata @> jsonb_build_object('application_id', _application_id);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_seller_application(text, text, text, text, uuid[], text) FROM anon, public;
REVOKE ALL ON FUNCTION public.admin_review_seller_application(uuid, text, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.submit_seller_application(text, text, text, text, uuid[], text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_seller_application(uuid, text, text) TO authenticated;
