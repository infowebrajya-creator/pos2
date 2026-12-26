-- ==============================================================================
-- MENU IMPORT SQL (DOSA, UTTAPAM, BEVERAGES, IDLI, WADA, UPMA)
-- Run this in your Supabase SQL Editor after 00_complete_setup.sql
-- ==============================================================================

-- 1. Insert Menu Categories
INSERT INTO public.categories (name, description, display_order, is_active)
VALUES
  ('Dosa', 'South Indian Dosas', 1, TRUE),
  ('Uttapam', 'Freshly prepared Uttapams', 2, TRUE),
  ('Idli', 'Steamed & special Idlis', 3, TRUE),
  ('Wada', 'Crispy Wadas', 4, TRUE),
  ('Upma', 'Hot Upma varieties', 5, TRUE),
  ('Beverages', 'Water & Filter Coffee', 6, TRUE)
ON CONFLICT (name) DO NOTHING;

-- 2. Insert Menu Items (Idempotent: safe to re-run)
INSERT INTO public.products (
  id, sku, name, category, unit, mrp, purchase_rate, sale_rate,
  hsn_code, gst_rate, tax_type, stock_qty, min_stock_level, is_active
)
VALUES
  -- DOSA
  ('prod_menu_dosa_01', 'DOSA-01', 'Plain Dosa', 'Dosa', 'Plate', 60, 24, 60, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_dosa_02', 'DOSA-02', 'Masala Dosa', 'Dosa', 'Plate', 70, 28, 70, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_dosa_03', 'DOSA-03', 'Mysore Masala Dosa Cheese', 'Dosa', 'Plate', 80, 32, 80, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_dosa_04', 'DOSA-04', 'Masala Dosa (Special)', 'Dosa', 'Plate', 90, 36, 90, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_dosa_05', 'DOSA-05', 'Butter Cheese Masala Dosa', 'Dosa', 'Plate', 100, 40, 100, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_dosa_06', 'DOSA-06', 'Ghee Podi Masala Dosa', 'Dosa', 'Plate', 90, 36, 90, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_dosa_07', 'DOSA-07', 'Butter Masala Dosa', 'Dosa', 'Plate', 80, 32, 80, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_dosa_08', 'DOSA-08', 'Cut Piece Masala Dosa', 'Dosa', 'Plate', 80, 32, 80, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_dosa_09', 'DOSA-09', 'Shezwan Dosa', 'Dosa', 'Plate', 80, 32, 80, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_dosa_10', 'DOSA-10', 'Junction Special Dosa', 'Dosa', 'Plate', 110, 44, 110, '9963', 5.00, 'inclusive', 999, 5, TRUE),

  -- UTTAPAM
  ('prod_menu_utt_01', 'UTT-01', 'Onion Uttapam', 'Uttapam', 'Plate', 70, 28, 70, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_utt_02', 'UTT-02', 'Onion Tomato Uttapam', 'Uttapam', 'Plate', 80, 32, 80, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_utt_03', 'UTT-03', 'Mix Uttapam', 'Uttapam', 'Plate', 90, 36, 90, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_utt_04', 'UTT-04', 'Cheese Uttapam', 'Uttapam', 'Plate', 90, 36, 90, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_utt_05', 'UTT-05', 'Mix Cheese Uttapam', 'Uttapam', 'Plate', 100, 40, 100, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_utt_06', 'UTT-06', 'Tomato Uttapam', 'Uttapam', 'Plate', 90, 36, 90, '9963', 5.00, 'inclusive', 999, 5, TRUE),

  -- BEVERAGES
  ('prod_menu_bev_01', 'BEV-01', 'Water (500ml)', 'Beverages', 'Btl', 10, 5, 10, '2201', 18.00, 'inclusive', 999, 10, TRUE),
  ('prod_menu_bev_02', 'BEV-02', 'Water (1L)', 'Beverages', 'Btl', 20, 10, 20, '2201', 18.00, 'inclusive', 999, 10, TRUE),
  ('prod_menu_bev_03', 'BEV-03', 'Coffee', 'Beverages', 'Cup', 30, 12, 30, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_bev_04', 'BEV-04', 'Filter Coffee', 'Beverages', 'Cup', 35, 14, 35, '9963', 5.00, 'inclusive', 999, 5, TRUE),

  -- IDLI
  ('prod_menu_idli_01', 'IDLI-01', 'Idli (Half)', 'Idli', 'Plate', 20, 8, 20, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_idli_02', 'IDLI-02', 'Idli (Full)', 'Idli', 'Plate', 30, 12, 30, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_idli_03', 'IDLI-03', 'Rava Idli (Half)', 'Idli', 'Plate', 30, 12, 30, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_idli_04', 'IDLI-04', 'Rava Idli (Full)', 'Idli', 'Plate', 50, 20, 50, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_idli_05', 'IDLI-05', 'Ghee Idli (Half)', 'Idli', 'Plate', 25, 10, 25, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_idli_06', 'IDLI-06', 'Ghee Idli (Full)', 'Idli', 'Plate', 50, 20, 50, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_idli_07', 'IDLI-07', 'Butter Idli (Half)', 'Idli', 'Plate', 30, 12, 30, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_idli_08', 'IDLI-08', 'Butter Idli (Full)', 'Idli', 'Plate', 40, 16, 40, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_idli_09', 'IDLI-09', 'Podi Mini Idli', 'Idli', 'Plate', 70, 28, 70, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_idli_10', 'IDLI-10', 'Thatte Idli', 'Idli', 'Plate', 70, 28, 70, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_idli_11', 'IDLI-11', 'Masala Fry Idli', 'Idli', 'Plate', 90, 36, 90, '9963', 5.00, 'inclusive', 999, 5, TRUE),

  -- WADA
  ('prod_menu_wada_01', 'WADA-01', 'Medu Wada (Half)', 'Wada', 'Plate', 30, 12, 30, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_wada_02', 'WADA-02', 'Medu Wada (Full)', 'Wada', 'Plate', 50, 20, 50, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_wada_03', 'WADA-03', 'Idli Wada Mix', 'Wada', 'Plate', 50, 20, 50, '9963', 5.00, 'inclusive', 999, 5, TRUE),

  -- UPMA
  ('prod_menu_upma_01', 'UPMA-01', 'Upma', 'Upma', 'Plate', 50, 20, 50, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_upma_02', 'UPMA-02', 'Butter Upma', 'Upma', 'Plate', 60, 24, 60, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_upma_03', 'UPMA-03', 'Ghee Upma', 'Upma', 'Plate', 60, 24, 60, '9963', 5.00, 'inclusive', 999, 5, TRUE),
  ('prod_menu_upma_04', 'UPMA-04', 'Ghee Podi Upma', 'Upma', 'Plate', 70, 28, 70, '9963', 5.00, 'inclusive', 999, 5, TRUE)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  unit = EXCLUDED.unit,
  mrp = EXCLUDED.mrp,
  sale_rate = EXCLUDED.sale_rate,
  hsn_code = EXCLUDED.hsn_code,
  gst_rate = EXCLUDED.gst_rate,
  is_active = TRUE;
