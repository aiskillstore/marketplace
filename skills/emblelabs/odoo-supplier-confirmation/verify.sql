SELECT o.name AS po,l.id AS line,p.default_code AS item,
       l.product_qty::int AS units,l.price_unit::numeric(12,2) AS price,
       c.name AS currency,l.date_planned::date AS delivery,
       l.qty_received::int AS received,m.product_uom_qty::int AS move_units,
       m.date_deadline::date AS deadline,m.state AS move_status
FROM purchase_order o JOIN purchase_order_line l ON l.order_id=o.id
JOIN res_currency c ON c.id=o.currency_id
JOIN product_product p ON p.id=l.product_id
LEFT JOIN stock_move m ON m.purchase_line_id=l.id
ORDER BY o.name,l.id,m.id;
