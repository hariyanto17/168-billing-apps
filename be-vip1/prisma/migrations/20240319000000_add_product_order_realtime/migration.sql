-- Create function to notify new product order
CREATE OR REPLACE FUNCTION notify_product_order()
RETURNS trigger AS $$
DECLARE
  payload JSON;
  notification_text TEXT;
BEGIN
  -- Build the notification payload with order items
  SELECT json_build_object(
    'id', NEW.id,
    'tableId', NEW.tableId,
    'totalAmount', NEW.totalAmount,
    'note', NEW.note,
    'status', NEW.status,
    'createdAt', NEW.createdAt,
    'updatedAt', NEW.updatedAt
  ) INTO payload;

  -- Convert to text for pg_notify
  notification_text = payload::text;

  -- Send notification
  PERFORM pg_notify('product_order_event', notification_text);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for INSERT on ProductOrder
CREATE TRIGGER trigger_product_order_insert
AFTER INSERT ON "ProductOrder"
FOR EACH ROW
EXECUTE FUNCTION notify_product_order();

-- Create trigger for UPDATE on ProductOrder
CREATE TRIGGER trigger_product_order_update
AFTER UPDATE ON "ProductOrder"
FOR EACH ROW
EXECUTE FUNCTION notify_product_order();
