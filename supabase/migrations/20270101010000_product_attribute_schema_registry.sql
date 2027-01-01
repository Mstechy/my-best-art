-- Tradibu product schema registry.
--
-- This is an additive, forward-only migration. It creates the persistent
-- admin-controlled extension layer for category product types and attributes;
-- it does not rewrite existing products, categories, or migration history.
-- Existing code-defined product types remain valid while this registry is empty.

CREATE TABLE public.product_type_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  key text NOT NULL,
  label text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'archived')),
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_type_definitions_key_format CHECK (key ~ '^[a-z][a-z0-9_-]{1,79}$'),
  CONSTRAINT product_type_definitions_label_length CHECK (char_length(btrim(label)) BETWEEN 2 AND 120),
  CONSTRAINT product_type_definitions_unique_key UNIQUE (category_id, key)
);

CREATE TABLE public.product_attribute_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_type_id uuid NOT NULL REFERENCES public.product_type_definitions(id) ON DELETE CASCADE,
  key text NOT NULL,
  label text NOT NULL,
  field_type text NOT NULL DEFAULT 'text' CHECK (field_type IN ('text', 'textarea', 'number', 'boolean', 'select', 'multiselect', 'date', 'url')),
  required boolean NOT NULL DEFAULT false,
  filterable boolean NOT NULL DEFAULT false,
  searchable boolean NOT NULL DEFAULT false,
  options jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(options) = 'array'),
  unit text,
  placeholder text,
  help_text text,
  validation jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(validation) = 'object'),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_attribute_definitions_key_format CHECK (key ~ '^[a-z][a-z0-9_-]{1,79}$'),
  CONSTRAINT product_attribute_definitions_label_length CHECK (char_length(btrim(label)) BETWEEN 2 AND 120),
  CONSTRAINT product_attribute_definitions_unique_key UNIQUE (product_type_id, key)
);

ALTER TABLE public.product_type_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_attribute_definitions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read active product schemas"
  ON public.product_type_definitions FOR SELECT TO public
  USING (
    (status = 'active' AND EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = category_id AND coalesce(c.is_active, true)
    ))
    OR public.has_role(auth.uid(), 'admin'::text)
  );

CREATE POLICY "Admins manage product type schemas"
  ON public.product_type_definitions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::text))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::text));

CREATE POLICY "Public can read active product attributes"
  ON public.product_attribute_definitions FOR SELECT TO public
  USING (
    is_active AND EXISTS (
      SELECT 1
      FROM public.product_type_definitions pt
      JOIN public.categories c ON c.id = pt.category_id
      WHERE pt.id = product_type_id
        AND pt.status = 'active'
        AND coalesce(c.is_active, true)
    )
  );

CREATE POLICY "Admins manage product attributes"
  ON public.product_attribute_definitions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::text))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::text));

CREATE INDEX product_type_definitions_category_status_idx
  ON public.product_type_definitions (category_id, status, sort_order);
CREATE INDEX product_attribute_definitions_type_active_idx
  ON public.product_attribute_definitions (product_type_id, is_active, sort_order);

CREATE TRIGGER update_product_type_definitions_updated_at
  BEFORE UPDATE ON public.product_type_definitions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_product_attribute_definitions_updated_at
  BEFORE UPDATE ON public.product_attribute_definitions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Server-side validation for every seller-owned product write. The client form
-- and CSV preview are convenience layers, not trust boundaries. This trigger
-- only enforces persistent schemas; legacy code-defined types continue through
-- the existing product workflow until their definitions are moved into the
-- registry intentionally.
CREATE OR REPLACE FUNCTION public.validate_persistent_product_attributes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  type_key text := NEW.variants -> 'productType' ->> 'key';
  type_id uuid;
  type_status text;
  category_has_persistent_types boolean;
  attribute_row record;
  value_text text;
  values_text text[];
  option text;
  number_value numeric;
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin'::text) THEN
    RETURN NEW;
  END IF;

  IF NEW.category_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.categories c
    WHERE c.id = NEW.category_id AND coalesce(c.is_active, true)
  ) THEN
    RAISE EXCEPTION 'Product category is not active for seller listings';
  END IF;

  SELECT pt.id, pt.status INTO type_id, type_status
  FROM public.product_type_definitions pt
  WHERE pt.category_id = NEW.category_id
    AND pt.key = type_key
  LIMIT 1;

  SELECT EXISTS (
    SELECT 1 FROM public.product_type_definitions pt
    WHERE pt.category_id = NEW.category_id
  ) INTO category_has_persistent_types;

  IF type_id IS NULL THEN
    IF category_has_persistent_types THEN
      RAISE EXCEPTION 'Choose an active administrator-approved product type for this category';
    END IF;
    -- Existing categories have reviewed code-defined product types that are
    -- intentionally not copied into this additive registry. Leave those
    -- legacy writes on their existing path; any matching persistent type is
    -- fully validated below. The seller UI still exposes only code-approved
    -- and active persistent types, and product approval remains mandatory.
    RETURN NEW;
  END IF;

  IF type_status <> 'active' THEN
    RAISE EXCEPTION 'This product type is not active for seller listings';
  END IF;

  IF jsonb_typeof(coalesce(NEW.variants -> 'categoryAttributes', '{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION 'Product category attributes must be a JSON object';
  END IF;
  IF octet_length(coalesce(NEW.variants -> 'categoryAttributes', '{}'::jsonb)::text) > 65536 THEN
    RAISE EXCEPTION 'Product category attributes are too large';
  END IF;

  FOR attribute_row IN
    SELECT *
    FROM public.product_attribute_definitions
    WHERE product_type_id = type_id AND is_active
    ORDER BY sort_order, label
  LOOP
    value_text := nullif(btrim(NEW.variants -> 'categoryAttributes' ->> attribute_row.key), '');
    IF attribute_row.required AND value_text IS NULL THEN
      RAISE EXCEPTION 'Required product attribute is missing: %', attribute_row.label;
    END IF;
    IF value_text IS NULL THEN CONTINUE; END IF;

    IF attribute_row.validation ? 'min_length'
      AND char_length(value_text) < (attribute_row.validation->>'min_length')::integer THEN
      RAISE EXCEPTION 'Product attribute is shorter than its minimum: %', attribute_row.label;
    END IF;
    IF attribute_row.validation ? 'max_length'
      AND char_length(value_text) > (attribute_row.validation->>'max_length')::integer THEN
      RAISE EXCEPTION 'Product attribute exceeds its maximum length: %', attribute_row.label;
    END IF;

    IF attribute_row.field_type IN ('select', 'multiselect') AND jsonb_array_length(attribute_row.options) > 0 THEN
      values_text := CASE
        WHEN attribute_row.field_type = 'multiselect'
          THEN regexp_split_to_array(value_text, '\s*,\s*')
        ELSE ARRAY[value_text]
      END;
      FOREACH option IN ARRAY values_text LOOP
        IF NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(attribute_row.options) allowed(value)
          WHERE lower(btrim(allowed.value)) = lower(btrim(option))
        ) THEN
          RAISE EXCEPTION 'Invalid option for product attribute: %', attribute_row.label;
        END IF;
      END LOOP;
    ELSIF attribute_row.field_type = 'boolean' AND lower(value_text) NOT IN ('true', 'false', 'yes', 'no') THEN
      RAISE EXCEPTION 'Boolean product attribute must be Yes or No: %', attribute_row.label;
    ELSIF attribute_row.field_type = 'number' THEN
      BEGIN
        number_value := value_text::numeric;
      EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
        RAISE EXCEPTION 'Numeric product attribute is invalid: %', attribute_row.label;
      END;
      IF attribute_row.validation ? 'min_value' AND number_value < (attribute_row.validation->>'min_value')::numeric THEN
        RAISE EXCEPTION 'Numeric product attribute is below its minimum: %', attribute_row.label;
      END IF;
      IF attribute_row.validation ? 'max_value' AND number_value > (attribute_row.validation->>'max_value')::numeric THEN
        RAISE EXCEPTION 'Numeric product attribute exceeds its maximum: %', attribute_row.label;
      END IF;
    ELSIF attribute_row.field_type = 'date' THEN
      BEGIN
        PERFORM value_text::date;
      EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
        RAISE EXCEPTION 'Date product attribute is invalid: %', attribute_row.label;
      END;
    ELSIF attribute_row.field_type = 'url' AND value_text !~ '^https?://[^[:space:]]+$' THEN
      RAISE EXCEPTION 'URL product attribute is invalid: %', attribute_row.label;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_persistent_product_attributes ON public.products;
CREATE TRIGGER trg_validate_persistent_product_attributes
  BEFORE INSERT OR UPDATE OF category_id, variants ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.validate_persistent_product_attributes();

REVOKE ALL ON FUNCTION public.validate_persistent_product_attributes() FROM PUBLIC;

NOTIFY pgrst, 'reload schema';
