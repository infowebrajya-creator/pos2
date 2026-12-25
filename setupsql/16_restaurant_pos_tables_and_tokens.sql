-- ============================================================================
-- 16. Restaurant POS: Dining Tables, KOTs, Daily Token System & Packing Charge
-- Safe to re-run (idempotent IF NOT EXISTS / ADD COLUMN IF NOT EXISTS)
-- ============================================================================

-- 1. Menu / Product Restaurant Fields
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS food_type TEXT DEFAULT 'veg',
  ADD COLUMN IF NOT EXISTS kitchen_station TEXT DEFAULT 'Kitchen',
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT true;

-- 2. Invoice Restaurant, Token & Delivery Packing Fields
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS token_number INTEGER,
  ADD COLUMN IF NOT EXISTS token_date TEXT,
  ADD COLUMN IF NOT EXISTS order_type TEXT DEFAULT 'dine_in',
  ADD COLUMN IF NOT EXISTS table_id TEXT,
  ADD COLUMN IF NOT EXISTS table_name TEXT,
  ADD COLUMN IF NOT EXISTS waiter_name TEXT,
  ADD COLUMN IF NOT EXISTS guest_count INTEGER,
  ADD COLUMN IF NOT EXISTS packing_charge NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_charge NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS service_charge_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS service_charge_amount NUMERIC(12, 2) NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_invoices_token_date ON public.invoices (token_date DESC, token_number);
CREATE INDEX IF NOT EXISTS idx_invoices_table_id ON public.invoices (table_id);

-- 3. Dining Tables (Floor Plan)
CREATE TABLE IF NOT EXISTS public.dining_tables (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  area TEXT NOT NULL DEFAULT 'Main Hall',
  capacity INTEGER NOT NULL DEFAULT 4,
  status TEXT NOT NULL DEFAULT 'available', -- 'available' | 'occupied' | 'billed' | 'reserved'
  current_order_id TEXT,
  waiter_name TEXT,
  guest_count INTEGER,
  running_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  occupied_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dining_tables_status ON public.dining_tables (status);

-- 4. Kitchen Order Tickets (KOTs)
CREATE TABLE IF NOT EXISTS public.kots (
  id TEXT PRIMARY KEY,
  kot_number TEXT NOT NULL,
  token_number INTEGER,
  token_date TEXT,
  order_type TEXT NOT NULL DEFAULT 'dine_in',
  table_id TEXT,
  table_name TEXT,
  waiter_name TEXT,
  station TEXT NOT NULL DEFAULT 'Kitchen',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'sent', -- 'pending' | 'sent' | 'preparing' | 'ready' | 'served'
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kots_token_date ON public.kots (token_date DESC, token_number);
CREATE INDEX IF NOT EXISTS idx_kots_table_id ON public.kots (table_id);
CREATE INDEX IF NOT EXISTS idx_kots_created_at ON public.kots (created_at DESC);

-- 5. Row Level Security (authenticated users)
ALTER TABLE public.dining_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kots ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'dining_tables' AND policyname = 'dining_tables_auth_all'
  ) THEN
    CREATE POLICY dining_tables_auth_all ON public.dining_tables
      FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'kots' AND policyname = 'kots_auth_all'
  ) THEN
    CREATE POLICY kots_auth_all ON public.kots
      FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 6. Enable Realtime Publication (ignore if already added)
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.dining_tables;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.kots;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
