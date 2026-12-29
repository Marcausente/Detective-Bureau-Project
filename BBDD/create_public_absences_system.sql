-- ============================================================================
-- PUBLIC AUSENCIAS (ABSENCES) SYSTEM & ROSTER AUTO-SYNC
-- ============================================================================

-- 1. Tabla histórica de ausencias registradas desde el formulario público
CREATE TABLE IF NOT EXISTS public.plantilla_absences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  no_placa TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.plantilla_absences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view plantilla_absences" ON public.plantilla_absences;
CREATE POLICY "Authenticated users can view plantilla_absences"
  ON public.plantilla_absences
  FOR SELECT
  TO authenticated
  USING (true);

-- 2. RPC pública (sin login) para obtener la lista de agentes activos de la plantilla
DROP FUNCTION IF EXISTS public.get_public_plantilla_agents();
CREATE OR REPLACE FUNCTION public.get_public_plantilla_agents()
RETURNS TABLE (
  id TEXT,
  nombre TEXT,
  apellido TEXT,
  no_placa TEXT,
  rank_name TEXT,
  activity_status TEXT,
  absence_from TEXT,
  absence_until TEXT,
  absence_note TEXT
) AS $$
DECLARE
  v_raw TEXT;
  v_arr JSONB;
BEGIN
  SELECT value INTO v_raw
  FROM public.app_settings
  WHERE key = 'plantilla_agents'
  LIMIT 1;

  IF v_raw IS NOT NULL AND trim(v_raw) <> '' THEN
    BEGIN
      v_arr := v_raw::JSONB;
      IF jsonb_typeof(v_arr) = 'array' AND jsonb_array_length(v_arr) > 0 THEN
        RETURN QUERY
        SELECT
          (elem->>'id')::TEXT AS id,
          COALESCE(elem->>'nombre', '')::TEXT AS nombre,
          COALESCE(elem->>'apellido', '')::TEXT AS apellido,
          COALESCE(elem->>'no_placa', '')::TEXT AS no_placa,
          COALESCE(elem->>'rank_name', '')::TEXT AS rank_name,
          COALESCE(elem->>'activity_status', 'Activo')::TEXT AS activity_status,
          NULLIF(COALESCE(elem->>'absence_from', ''), '')::TEXT AS absence_from,
          NULLIF(COALESCE(elem->>'absence_until', ''), '')::TEXT AS absence_until,
          NULLIF(COALESCE(elem->>'absence_note', ''), '')::TEXT AS absence_note
        FROM jsonb_array_elements(v_arr) AS elem
        WHERE COALESCE((elem->>'is_divider')::BOOLEAN, false) = false
          AND COALESCE((elem->>'is_placeholder')::BOOLEAN, false) = false
          AND (trim(COALESCE(elem->>'nombre', '')) <> '' OR trim(COALESCE(elem->>'apellido', '')) <> '');
        RETURN;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  -- Fallback a tabla public.plantilla_agents
  RETURN QUERY
  SELECT
    pa.id::TEXT,
    COALESCE(pa.nombre, '')::TEXT,
    COALESCE(pa.apellido, '')::TEXT,
    COALESCE(pa.no_placa, '')::TEXT,
    COALESCE(pa.rank_name, '')::TEXT,
    COALESCE(pa.activity_status, 'Activo')::TEXT,
    NULL::TEXT,
    NULL::TEXT,
    NULL::TEXT
  FROM public.plantilla_agents pa
  WHERE COALESCE(pa.is_divider, false) = false
    AND COALESCE(pa.is_placeholder, false) = false
    AND (trim(COALESCE(pa.nombre, '')) <> '' OR trim(COALESCE(pa.apellido, '')) <> '')
  ORDER BY pa.order_index ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public;

GRANT EXECUTE ON FUNCTION public.get_public_plantilla_agents() TO anon, authenticated;

-- 3. RPC pública (sin login) para registrar una ausencia y reflejarla en la plantilla
DROP FUNCTION IF EXISTS public.submit_public_absence(TEXT, DATE, DATE, TEXT);
CREATE OR REPLACE FUNCTION public.submit_public_absence(
  p_agent_id TEXT,
  p_start_date DATE,
  p_end_date DATE,
  p_reason TEXT
)
RETURNS JSONB AS $$
DECLARE
  v_raw TEXT;
  v_arr JSONB;
  v_new_arr JSONB := '[]'::JSONB;
  v_elem JSONB;
  v_found BOOLEAN := false;
  v_agent_name TEXT := '';
  v_no_placa TEXT := '';
  v_clean_reason TEXT := trim(COALESCE(p_reason, ''));
  v_activate_now BOOLEAN := false;
  v_days INTEGER;
BEGIN
  IF p_agent_id IS NULL OR trim(p_agent_id) = '' THEN
    RAISE EXCEPTION 'Debes seleccionar a una persona de la plantilla.';
  END IF;

  IF p_start_date IS NULL OR p_end_date IS NULL THEN
    RAISE EXCEPTION 'Debes indicar la fecha de inicio y la fecha de fin.';
  END IF;

  IF p_end_date < p_start_date THEN
    RAISE EXCEPTION 'La fecha de fin no puede ser anterior a la fecha de inicio.';
  END IF;

  v_days := (p_end_date - p_start_date) + 1;
  IF v_days > 14 THEN
    RAISE EXCEPTION 'Si la ausencia dura más de dos semanas (14 días) o es indefinida, debes abrir un ticket.';
  END IF;

  IF v_clean_reason = '' THEN
    RAISE EXCEPTION 'Debes indicar el motivo de la ausencia.';
  END IF;

  v_activate_now := (CURRENT_DATE >= p_start_date AND CURRENT_DATE <= p_end_date);

  SELECT value INTO v_raw
  FROM public.app_settings
  WHERE key = 'plantilla_agents'
  LIMIT 1;

  IF v_raw IS NULL OR trim(v_raw) = '' THEN
    RAISE EXCEPTION 'No hay datos de plantilla disponibles.';
  END IF;

  v_arr := v_raw::JSONB;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(v_arr)
  LOOP
    IF (v_elem->>'id') = p_agent_id THEN
      v_found := true;
      v_agent_name := trim(COALESCE(v_elem->>'nombre', '') || ' ' || COALESCE(v_elem->>'apellido', ''));
      v_no_placa := COALESCE(v_elem->>'no_placa', '');

      v_elem := v_elem
        || jsonb_build_object(
          'absence_from', p_start_date::TEXT,
          'absence_until', p_end_date::TEXT,
          'absence_note', v_clean_reason
        );

      IF v_activate_now THEN
        v_elem := v_elem || jsonb_build_object('activity_status', 'Vacaciones');
      END IF;
    END IF;

    v_new_arr := v_new_arr || jsonb_build_array(v_elem);
  END LOOP;

  IF NOT v_found THEN
    RAISE EXCEPTION 'No se encontró el agente seleccionado en la plantilla.';
  END IF;

  INSERT INTO public.app_settings (key, value, updated_at)
  VALUES ('plantilla_agents', v_new_arr::TEXT, NOW())
  ON CONFLICT (key) DO UPDATE SET
    value = EXCLUDED.value,
    updated_at = NOW();

  -- Actualizar tabla espejo si existe el agente y está activa ahora
  IF v_activate_now THEN
    UPDATE public.plantilla_agents
    SET activity_status = 'Vacaciones', updated_at = NOW()
    WHERE id::TEXT = p_agent_id;
  END IF;

  INSERT INTO public.plantilla_absences (
    agent_id,
    agent_name,
    no_placa,
    start_date,
    end_date,
    reason,
    status
  )
  VALUES (
    p_agent_id,
    COALESCE(NULLIF(v_agent_name, ''), p_agent_id),
    NULLIF(v_no_placa, ''),
    p_start_date,
    p_end_date,
    v_clean_reason,
    CASE WHEN v_activate_now THEN 'active' ELSE 'scheduled' END
  );

  RETURN jsonb_build_object(
    'success', true,
    'agent_name', v_agent_name,
    'start_date', p_start_date::TEXT,
    'end_date', p_end_date::TEXT,
    'activated_now', v_activate_now
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public;

GRANT EXECUTE ON FUNCTION public.submit_public_absence(TEXT, DATE, DATE, TEXT) TO anon, authenticated;
