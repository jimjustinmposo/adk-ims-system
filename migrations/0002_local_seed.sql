INSERT INTO products (item_code, item_name, unit, brand, minimum_stock) VALUES
  ('MED-001', 'Disposable Nitrile Gloves', 'Box', 'SafeTouch', 15),
  ('CLN-014', 'Surface Disinfectant 5L', 'Can', 'PureGuard', 10),
  ('PPE-008', 'Surgical Masks, 3-ply', 'Box', 'CarePlus', 20),
  ('LAB-022', 'Sterile Sample Tubes', 'Pack', NULL, 8)
ON CONFLICT(item_code) DO NOTHING;

INSERT INTO suppliers (name) VALUES ('SafeTouch Supply'), ('PureGuard Gulf'), ('CarePlus Medical')
ON CONFLICT(name) DO NOTHING;

INSERT INTO batches (stockroom_batch_id, product_id, supplier_id, supplier_batch_number, expiry_date, quantity_on_hand)
SELECT 'SR-2026-0042', p.id, s.id, 'NT-8831', '2027-10-14', 42 FROM products p, suppliers s WHERE p.item_code='MED-001' AND s.name='SafeTouch Supply'
ON CONFLICT(stockroom_batch_id) DO NOTHING;
INSERT INTO batches (stockroom_batch_id, product_id, supplier_id, supplier_batch_number, expiry_date, quantity_on_hand)
SELECT 'SR-2026-0071', p.id, s.id, 'NT-9210', '2028-03-22', 30 FROM products p, suppliers s WHERE p.item_code='MED-001' AND s.name='SafeTouch Supply'
ON CONFLICT(stockroom_batch_id) DO NOTHING;
INSERT INTO batches (stockroom_batch_id, product_id, supplier_id, supplier_batch_number, expiry_date, quantity_on_hand)
SELECT 'SR-2026-0038', p.id, s.id, 'PG-4417', '2026-12-18', 8 FROM products p, suppliers s WHERE p.item_code='CLN-014' AND s.name='PureGuard Gulf'
ON CONFLICT(stockroom_batch_id) DO NOTHING;
INSERT INTO batches (stockroom_batch_id, product_id, supplier_id, supplier_batch_number, expiry_date, quantity_on_hand)
SELECT 'SR-2026-0066', p.id, s.id, 'PG-5020', '2027-09-30', 24 FROM products p, suppliers s WHERE p.item_code='CLN-014' AND s.name='PureGuard Gulf'
ON CONFLICT(stockroom_batch_id) DO NOTHING;
INSERT INTO batches (stockroom_batch_id, product_id, supplier_id, supplier_batch_number, expiry_date, quantity_on_hand)
SELECT 'SR-2026-0051', p.id, s.id, 'CP-1720', '2028-01-12', 67 FROM products p, suppliers s WHERE p.item_code='PPE-008' AND s.name='CarePlus Medical'
ON CONFLICT(stockroom_batch_id) DO NOTHING;
INSERT INTO batches (stockroom_batch_id, product_id, supplier_batch_number, expiry_date, quantity_on_hand)
SELECT 'SR-2026-0019', p.id, 'LAB-230', '2026-12-14', 5 FROM products p WHERE p.item_code='LAB-022'
ON CONFLICT(stockroom_batch_id) DO NOTHING;