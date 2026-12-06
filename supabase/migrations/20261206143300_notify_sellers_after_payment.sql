CREATE OR REPLACE FUNCTION public.notify_new_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  should_notify boolean := false;
BEGIN
  IF NEW.payment_status = 'paid' THEN
    IF TG_OP = 'INSERT' THEN
      should_notify := true;
    ELSE
      should_notify := OLD.payment_status IS DISTINCT FROM 'paid';
    END IF;
  END IF;

  IF should_notify THEN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (
      NEW.seller_id,
      'order_new',
      'New order received',
      format('Order %s is paid: %s %s', NEW.id, NEW.total_amount, COALESCE(NULLIF(NEW.currency, ''), 'currency unknown')),
      '/seller/orders'
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_notify_new ON public.orders;
CREATE TRIGGER trg_orders_notify_new
  AFTER INSERT OR UPDATE OF payment_status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_new_order();
