CREATE OR REPLACE FUNCTION public.update_seller_order_fulfillment(
  p_order_id uuid,
  p_status order_status DEFAULT NULL,
  p_carrier text DEFAULT NULL,
  p_tracking_number text DEFAULT NULL,
  p_estimated_delivery timestamptz DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_order public.orders%ROWTYPE;
  next_carrier text;
  next_tracking_number text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_seller_capable(auth.uid()) THEN
    RAISE EXCEPTION 'Seller access required';
  END IF;

  SELECT * INTO current_order
  FROM public.orders
  WHERE id = p_order_id AND seller_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;

  IF p_status IS NOT NULL AND p_status <> current_order.status THEN
    IF NOT (
      (current_order.status = 'pending'::order_status AND p_status IN ('processing'::order_status, 'shipped'::order_status, 'cancelled'::order_status)) OR
      (current_order.status = 'processing'::order_status AND p_status IN ('shipped'::order_status, 'cancelled'::order_status))
    ) THEN
      RAISE EXCEPTION 'Invalid seller order status transition from % to %', current_order.status, p_status;
    END IF;
  END IF;

  next_carrier := coalesce(nullif(trim(p_carrier), ''), current_order.carrier);
  next_tracking_number := coalesce(nullif(trim(p_tracking_number), ''), current_order.tracking_number);
  IF p_status = 'shipped'::order_status AND (next_carrier IS NULL OR next_tracking_number IS NULL) THEN
    RAISE EXCEPTION 'Carrier and tracking number are required before shipping an order';
  END IF;

  UPDATE public.orders SET
    status = coalesce(p_status, status), carrier = next_carrier,
    tracking_number = next_tracking_number,
    estimated_delivery = coalesce(p_estimated_delivery, estimated_delivery), updated_at = now()
  WHERE id = p_order_id;
END;
$$;

DROP POLICY IF EXISTS "Users upload to their own folder in product-images" ON storage.objects;
DROP POLICY IF EXISTS "Seller-capable users can upload product images" ON storage.objects;
DROP POLICY IF EXISTS "Sellers upload product images to own folder" ON storage.objects;
DROP POLICY IF EXISTS "Users upload offers/reviews to own folder" ON storage.objects;
DROP POLICY IF EXISTS "Buyers upload dispute proof to own folder" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload to product-images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload product images" ON storage.objects;
DROP POLICY IF EXISTS "Sellers and admins can upload product images" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload offer attachments to own folder" ON storage.objects;

CREATE POLICY "Seller uploads safe media to owned paths" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND public.is_seller_capable(auth.uid())
    AND (
      (
        (storage.foldername(name))[1] = auth.uid()::text
        AND CASE upper(storage.extension(name))
          WHEN 'JPG' THEN metadata->>'mimetype' = 'image/jpeg'
          WHEN 'JPEG' THEN metadata->>'mimetype' = 'image/jpeg'
          WHEN 'PNG' THEN metadata->>'mimetype' = 'image/png'
          WHEN 'WEBP' THEN metadata->>'mimetype' = 'image/webp'
          WHEN 'GIF' THEN metadata->>'mimetype' = 'image/gif'
          WHEN 'MP4' THEN metadata->>'mimetype' = 'video/mp4'
          WHEN 'MOV' THEN metadata->>'mimetype' = 'video/quicktime'
          WHEN 'WEBM' THEN metadata->>'mimetype' = 'video/webm'
          WHEN 'PDF' THEN metadata->>'mimetype' = 'application/pdf'
          ELSE false
        END
      )
      OR (
        (storage.foldername(name))[1] = 'stores'
        AND (storage.foldername(name))[2] = auth.uid()::text
        AND CASE upper(storage.extension(name))
          WHEN 'JPG' THEN metadata->>'mimetype' = 'image/jpeg'
          WHEN 'JPEG' THEN metadata->>'mimetype' = 'image/jpeg'
          WHEN 'PNG' THEN metadata->>'mimetype' = 'image/png'
          WHEN 'WEBP' THEN metadata->>'mimetype' = 'image/webp'
          WHEN 'GIF' THEN metadata->>'mimetype' = 'image/gif'
          ELSE false
        END
      )
    )
  );

-- Buyer uploads are limited to the app's avatar, offer, dispute, and review paths.
CREATE POLICY "Users upload safe files to own attachment paths" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND (
      (
        (storage.foldername(name))[1] = auth.uid()::text
        AND CASE upper(storage.extension(name))
          WHEN 'JPG' THEN metadata->>'mimetype' = 'image/jpeg'
          WHEN 'JPEG' THEN metadata->>'mimetype' = 'image/jpeg'
          WHEN 'PNG' THEN metadata->>'mimetype' = 'image/png'
          WHEN 'WEBP' THEN metadata->>'mimetype' = 'image/webp'
          WHEN 'GIF' THEN metadata->>'mimetype' = 'image/gif'
          ELSE false
        END
        AND EXISTS (
          SELECT 1
          FROM public.reviews AS r
          WHERE r.id::text = (storage.foldername(name))[2]
            AND r.buyer_id = auth.uid()
        )
      )
      OR (
        (storage.foldername(name))[1] = 'avatars'
        AND (storage.foldername(name))[2] = auth.uid()::text
        AND CASE upper(storage.extension(name))
          WHEN 'JPG' THEN metadata->>'mimetype' = 'image/jpeg'
          WHEN 'JPEG' THEN metadata->>'mimetype' = 'image/jpeg'
          WHEN 'PNG' THEN metadata->>'mimetype' = 'image/png'
          WHEN 'WEBP' THEN metadata->>'mimetype' = 'image/webp'
          WHEN 'GIF' THEN metadata->>'mimetype' = 'image/gif'
          ELSE false
        END
      )
      OR (
        (storage.foldername(name))[1] = 'offers'
        AND (storage.foldername(name))[2] = auth.uid()::text
        AND CASE upper(storage.extension(name))
          WHEN 'JPG' THEN metadata->>'mimetype' = 'image/jpeg'
          WHEN 'JPEG' THEN metadata->>'mimetype' = 'image/jpeg'
          WHEN 'PNG' THEN metadata->>'mimetype' = 'image/png'
          WHEN 'WEBP' THEN metadata->>'mimetype' = 'image/webp'
          WHEN 'GIF' THEN metadata->>'mimetype' = 'image/gif'
          WHEN 'PDF' THEN metadata->>'mimetype' = 'application/pdf'
          ELSE false
        END
      )
      OR (
        (storage.foldername(name))[1] = 'disputes'
        AND (storage.foldername(name))[2] = auth.uid()::text
        AND CASE upper(storage.extension(name))
          WHEN 'JPG' THEN metadata->>'mimetype' = 'image/jpeg'
          WHEN 'JPEG' THEN metadata->>'mimetype' = 'image/jpeg'
          WHEN 'PNG' THEN metadata->>'mimetype' = 'image/png'
          WHEN 'WEBP' THEN metadata->>'mimetype' = 'image/webp'
          WHEN 'GIF' THEN metadata->>'mimetype' = 'image/gif'
          WHEN 'PDF' THEN metadata->>'mimetype' = 'application/pdf'
          ELSE false
        END
      )
    )
  );

REVOKE ALL ON FUNCTION public.update_seller_order_fulfillment(uuid, order_status, text, text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_seller_order_fulfillment(uuid, order_status, text, text, timestamptz) TO authenticated;

NOTIFY pgrst, 'reload schema';
