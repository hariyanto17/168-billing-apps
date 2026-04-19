-- Create function to notify new product order
CREATE OR REPLACE FUNCTION notify_product_order()
RETURNS trigger AS $
BEGIN
  PERFORM pg_notify('product_order_event', row_to_json(NEW)::text);
  RETURN NEW;
END;
$ LANGUAGE plpgsql;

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
