-- ============================================================================
-- DIVISIÓN DE TRÁFICO (/trafico)
-- Tablas para operativos/controles viales y registro de infracciones/vehículos
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.trafico_operations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  location TEXT,
  operation_type TEXT NOT NULL DEFAULT 'Control Vial',
  status TEXT NOT NULL DEFAULT 'Activo',
  scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  officers_assigned TEXT,
  vehicles_checked INTEGER NOT NULL DEFAULT 0,
  citations_issued INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  images TEXT[] DEFAULT '{}',
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.trafico_citations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_name TEXT NOT NULL,
  vehicle_model TEXT,
  plate TEXT NOT NULL,
  infraction TEXT NOT NULL,
  fine_amount TEXT,
  impounded BOOLEAN NOT NULL DEFAULT false,
  location TEXT,
  notes TEXT,
  images TEXT[] DEFAULT '{}',
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.trafico_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trafico_citations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Trafico operations read for authenticated" ON public.trafico_operations;
CREATE POLICY "Trafico operations read for authenticated"
  ON public.trafico_operations FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Trafico operations write for authenticated" ON public.trafico_operations;
CREATE POLICY "Trafico operations write for authenticated"
  ON public.trafico_operations FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Trafico citations read for authenticated" ON public.trafico_citations;
CREATE POLICY "Trafico citations read for authenticated"
  ON public.trafico_citations FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Trafico citations write for authenticated" ON public.trafico_citations;
CREATE POLICY "Trafico citations write for authenticated"
  ON public.trafico_citations FOR ALL TO authenticated USING (true) WITH CHECK (true);

GRANT ALL ON public.trafico_operations TO authenticated;
GRANT ALL ON public.trafico_citations TO authenticated;
