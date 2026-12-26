-- ============================================================
-- 18_print_jobs.sql
-- Cloud Print Queue for Phone-to-PC Remote Silent Printing
-- ============================================================

CREATE TABLE IF NOT EXISTS public.print_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id text NOT NULL DEFAULT 'main',
  job_type text NOT NULL DEFAULT 'bill', -- 'bill' | 'kot'
  invoice_number text,
  token_number integer,
  html_payload text NOT NULL,
  escpos_base64 text,
  paper_size text NOT NULL DEFAULT '80mm', -- '80mm' | '58mm' | 'A5'
  printer_name text,
  source_device text,
  status text NOT NULL DEFAULT 'pending', -- 'pending' | 'printing' | 'printed' | 'failed'
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  printed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_print_jobs_status_created
  ON public.print_jobs (status, created_at DESC);

ALTER TABLE public.print_jobs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'print_jobs' AND policyname = 'print_jobs_all_pos'
  ) THEN
    CREATE POLICY print_jobs_all_pos ON public.print_jobs
      FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.print_jobs;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;
