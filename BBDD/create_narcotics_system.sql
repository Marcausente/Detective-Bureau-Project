-- ==============================================================================
-- NARCOTICS INTELLIGENCE, DRUG TRACKING, TRAFFICKERS & MAP ZONES SYSTEM
-- Accesible para Detective Bureau (y creación de zonas de narcóticos para Gang Unit)
-- ==============================================================================

-- 1. Tabla de Rastreo / Catálogo de Drogas (narcotics_drugs)
CREATE TABLE IF NOT EXISTS public.narcotics_drugs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    street_name TEXT DEFAULT '',
    category TEXT DEFAULT 'Estimulante',
    street_price TEXT DEFAULT '',
    wholesale_price TEXT DEFAULT '',
    cultivation_cost TEXT DEFAULT '',
    cultivation_method TEXT DEFAULT '',
    effects_notes TEXT DEFAULT '',
    general_info TEXT DEFAULT '',
    photos JSONB DEFAULT '[]'::jsonb,
    danger_level TEXT DEFAULT 'Medio',
    status TEXT DEFAULT 'Activa',
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Tabla de Perfiles de Narcotraficantes (narcotics_traffickers)
CREATE TABLE IF NOT EXISTS public.narcotics_traffickers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    alias TEXT DEFAULT '',
    citizen_id TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    photo_url TEXT DEFAULT '',
    gallery_photos JSONB DEFAULT '[]'::jsonb,
    status TEXT DEFAULT 'Activo',
    threat_level TEXT DEFAULT 'Medio',
    vehicles JSONB DEFAULT '[]'::jsonb,
    seized_drugs JSONB DEFAULT '[]'::jsonb,
    notes TEXT DEFAULT '',
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Relaciones Muchos-a-Muchos
-- 3.1 Narcotraficantes <-> Bandas / Grupos Criminales
CREATE TABLE IF NOT EXISTS public.narcotics_trafficker_gangs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trafficker_id UUID NOT NULL REFERENCES public.narcotics_traffickers(id) ON DELETE CASCADE,
    gang_id UUID NOT NULL REFERENCES public.gangs(id) ON DELETE CASCADE,
    role_in_gang TEXT DEFAULT 'Proveedor / Traficante',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(trafficker_id, gang_id)
);

-- 3.2 Narcotraficantes <-> Incidentes
CREATE TABLE IF NOT EXISTS public.narcotics_trafficker_incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trafficker_id UUID NOT NULL REFERENCES public.narcotics_traffickers(id) ON DELETE CASCADE,
    incident_id UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
    notes TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(trafficker_id, incident_id)
);

-- 3.3 Narcotraficantes <-> Interrogatorios
CREATE TABLE IF NOT EXISTS public.narcotics_trafficker_interrogations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trafficker_id UUID NOT NULL REFERENCES public.narcotics_traffickers(id) ON DELETE CASCADE,
    interrogation_id UUID NOT NULL REFERENCES public.interrogations(id) ON DELETE CASCADE,
    notes TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(trafficker_id, interrogation_id)
);

-- 3.4 Zonas de Mapa <-> Narcotraficantes (dónde venden)
CREATE TABLE IF NOT EXISTS public.narcotics_zone_traffickers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zone_id UUID NOT NULL REFERENCES public.map_zones(id) ON DELETE CASCADE,
    trafficker_id UUID NOT NULL REFERENCES public.narcotics_traffickers(id) ON DELETE CASCADE,
    notes TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(zone_id, trafficker_id)
);

-- 3.5 Zonas de Mapa <-> Tipos de Droga (qué drogas se venden en cada lado)
CREATE TABLE IF NOT EXISTS public.narcotics_zone_drugs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zone_id UUID NOT NULL REFERENCES public.map_zones(id) ON DELETE CASCADE,
    drug_id UUID NOT NULL REFERENCES public.narcotics_drugs(id) ON DELETE CASCADE,
    notes TEXT DEFAULT '',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(zone_id, drug_id)
);

-- 4. Habilitar RLS y políticas de acceso para Detective Bureau
ALTER TABLE public.narcotics_drugs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.narcotics_traffickers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.narcotics_trafficker_gangs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.narcotics_trafficker_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.narcotics_trafficker_interrogations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.narcotics_zone_traffickers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.narcotics_zone_drugs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "DB Auth All narcotics_drugs" ON public.narcotics_drugs;
CREATE POLICY "DB Auth All narcotics_drugs" ON public.narcotics_drugs
    FOR ALL TO authenticated
    USING (auth_is_gang_authorized())
    WITH CHECK (auth_is_gang_authorized());

DROP POLICY IF EXISTS "DB Auth All narcotics_traffickers" ON public.narcotics_traffickers;
CREATE POLICY "DB Auth All narcotics_traffickers" ON public.narcotics_traffickers
    FOR ALL TO authenticated
    USING (auth_is_gang_authorized())
    WITH CHECK (auth_is_gang_authorized());

DROP POLICY IF EXISTS "DB Auth All narcotics_trafficker_gangs" ON public.narcotics_trafficker_gangs;
CREATE POLICY "DB Auth All narcotics_trafficker_gangs" ON public.narcotics_trafficker_gangs
    FOR ALL TO authenticated
    USING (auth_is_gang_authorized())
    WITH CHECK (auth_is_gang_authorized());

DROP POLICY IF EXISTS "DB Auth All narcotics_trafficker_incidents" ON public.narcotics_trafficker_incidents;
CREATE POLICY "DB Auth All narcotics_trafficker_incidents" ON public.narcotics_trafficker_incidents
    FOR ALL TO authenticated
    USING (auth_is_gang_authorized())
    WITH CHECK (auth_is_gang_authorized());

DROP POLICY IF EXISTS "DB Auth All narcotics_trafficker_interrogations" ON public.narcotics_trafficker_interrogations;
CREATE POLICY "DB Auth All narcotics_trafficker_interrogations" ON public.narcotics_trafficker_interrogations
    FOR ALL TO authenticated
    USING (auth_is_gang_authorized())
    WITH CHECK (auth_is_gang_authorized());

DROP POLICY IF EXISTS "DB Auth All narcotics_zone_traffickers" ON public.narcotics_zone_traffickers;
CREATE POLICY "DB Auth All narcotics_zone_traffickers" ON public.narcotics_zone_traffickers
    FOR ALL TO authenticated
    USING (auth_is_gang_authorized())
    WITH CHECK (auth_is_gang_authorized());

DROP POLICY IF EXISTS "DB Auth All narcotics_zone_drugs" ON public.narcotics_zone_drugs;
CREATE POLICY "DB Auth All narcotics_zone_drugs" ON public.narcotics_zone_drugs
    FOR ALL TO authenticated
    USING (auth_is_gang_authorized())
    WITH CHECK (auth_is_gang_authorized());

-- 5. Ampliar map_zones con soporte de Zonas de Narcóticos
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='map_zones' AND column_name='is_narcotics_zone') THEN
        ALTER TABLE public.map_zones ADD COLUMN is_narcotics_zone BOOLEAN DEFAULT FALSE;
    END IF;
END $$;

-- Actualizar auth_is_gang_unit_member() para soportar Gang Unit tanto en divisions como subdivisions + mando/admin
CREATE OR REPLACE FUNCTION public.auth_is_gang_unit_member() RETURNS BOOLEAN AS $$
DECLARE
    v_is_gu BOOLEAN;
BEGIN
    SELECT (
        ('Gang Unit' = ANY(COALESCE(divisions, '{}'))) OR
        ('Gang Unit' = ANY(COALESCE(subdivisions, '{}'))) OR
        (LOWER(TRIM(COALESCE(rol::text, ''))) IN ('administrador', 'superadmin', 'comisionado', 'coordinador', 'coordinacion', 'coordinación'))
    ) INTO v_is_gu
    FROM public.users
    WHERE id = auth.uid();

    RETURN COALESCE(v_is_gu, false);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.auth_is_gang_unit_member() TO authenticated;

-- Recrear políticas RLS en map_zones asegurando compatibilidad con zonas de narcóticos y vigilancia
DROP POLICY IF EXISTS "Auth can view zones" ON public.map_zones;
CREATE POLICY "Auth can view zones" ON public.map_zones
    FOR SELECT TO authenticated
    USING (
        is_surveillance = false
        OR auth_is_gang_unit_member()
    );

DROP POLICY IF EXISTS "Auth can insert zones" ON public.map_zones;
CREATE POLICY "Auth can insert zones" ON public.map_zones
    FOR INSERT TO authenticated
    WITH CHECK (auth_is_gang_authorized());

DROP POLICY IF EXISTS "Auth can update zones" ON public.map_zones;
CREATE POLICY "Auth can update zones" ON public.map_zones
    FOR UPDATE TO authenticated
    USING (auth_is_gang_authorized());

DROP POLICY IF EXISTS "Auth can delete zones" ON public.map_zones;
CREATE POLICY "Auth can delete zones" ON public.map_zones
    FOR DELETE TO authenticated
    USING (auth_is_gang_authorized());

-- Actualizar RPCs de map_zones con soporte para p_is_narcotics_zone y datos enlazados
DROP FUNCTION IF EXISTS public.create_map_zone(text, text, jsonb, text, uuid, uuid, uuid, text, boolean, text, boolean);
DROP FUNCTION IF EXISTS public.create_map_zone(text, text, jsonb, text, uuid, uuid, uuid, text, boolean, text, boolean, boolean);

CREATE OR REPLACE FUNCTION public.create_map_zone(
    p_name TEXT,
    p_description TEXT,
    p_coordinates JSONB,
    p_type TEXT DEFAULT 'polygon',
    p_gang_id UUID DEFAULT NULL,
    p_case_id UUID DEFAULT NULL,
    p_incident_id UUID DEFAULT NULL,
    p_color TEXT DEFAULT '#ef4444',
    p_is_gang_zone BOOLEAN DEFAULT FALSE,
    p_emoji TEXT DEFAULT NULL,
    p_is_surveillance BOOLEAN DEFAULT FALSE,
    p_is_narcotics_zone BOOLEAN DEFAULT FALSE
) RETURNS UUID AS $$
DECLARE
    v_id UUID;
BEGIN
    IF NOT auth_is_gang_authorized() THEN RAISE EXCEPTION 'Access Denied'; END IF;

    IF COALESCE(p_is_surveillance, false) AND NOT auth_is_gang_unit_member() THEN
        RAISE EXCEPTION 'Access Denied: Gang Unit division required to create surveillance zones';
    END IF;

    IF COALESCE(p_is_narcotics_zone, false) AND NOT auth_is_gang_unit_member() THEN
        RAISE EXCEPTION 'Access Denied: Gang Unit division required to create narcotics zones';
    END IF;

    INSERT INTO public.map_zones (
        name, description, coordinates, type, gang_id, case_id, incident_id,
        color, is_gang_zone, emoji, is_surveillance, is_narcotics_zone, created_by
    )
    VALUES (
        p_name, p_description, p_coordinates, COALESCE(p_type, 'polygon'), p_gang_id, p_case_id, p_incident_id,
        COALESCE(p_color, '#ef4444'), COALESCE(p_is_gang_zone, false), p_emoji,
        COALESCE(p_is_surveillance, false), COALESCE(p_is_narcotics_zone, false), auth.uid()
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP FUNCTION IF EXISTS public.update_map_zone(uuid, text, text, uuid, uuid, uuid, text, boolean, text, boolean);
DROP FUNCTION IF EXISTS public.update_map_zone(uuid, text, text, uuid, uuid, uuid, text, boolean, text, boolean, boolean);

CREATE OR REPLACE FUNCTION public.update_map_zone(
    p_id UUID,
    p_name TEXT,
    p_description TEXT,
    p_gang_id UUID DEFAULT NULL,
    p_case_id UUID DEFAULT NULL,
    p_incident_id UUID DEFAULT NULL,
    p_color TEXT DEFAULT '#ef4444',
    p_is_gang_zone BOOLEAN DEFAULT FALSE,
    p_emoji TEXT DEFAULT NULL,
    p_is_surveillance BOOLEAN DEFAULT FALSE,
    p_is_narcotics_zone BOOLEAN DEFAULT FALSE
) RETURNS VOID AS $$
BEGIN
    IF NOT auth_is_gang_authorized() THEN RAISE EXCEPTION 'Access Denied'; END IF;

    IF (COALESCE(p_is_surveillance, false) OR EXISTS (SELECT 1 FROM public.map_zones WHERE id = p_id AND is_surveillance = true))
       AND NOT auth_is_gang_unit_member() THEN
        RAISE EXCEPTION 'Access Denied: Gang Unit division required for surveillance zones';
    END IF;

    IF (COALESCE(p_is_narcotics_zone, false) OR EXISTS (SELECT 1 FROM public.map_zones WHERE id = p_id AND is_narcotics_zone = true))
       AND NOT auth_is_gang_unit_member() THEN
        RAISE EXCEPTION 'Access Denied: Gang Unit division required to modify narcotics zones';
    END IF;

    UPDATE public.map_zones
    SET
        name = p_name,
        description = p_description,
        gang_id = p_gang_id,
        case_id = p_case_id,
        incident_id = p_incident_id,
        color = COALESCE(p_color, '#ef4444'),
        is_gang_zone = COALESCE(p_is_gang_zone, false),
        emoji = p_emoji,
        is_surveillance = COALESCE(p_is_surveillance, false),
        is_narcotics_zone = COALESCE(p_is_narcotics_zone, false)
    WHERE id = p_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP FUNCTION IF EXISTS public.get_map_zones();

CREATE OR REPLACE FUNCTION public.get_map_zones()
RETURNS TABLE (
    id UUID,
    name TEXT,
    description TEXT,
    coordinates JSONB,
    type TEXT,
    color TEXT,
    gang_id UUID,
    gang_name TEXT,
    case_id UUID,
    case_title TEXT,
    case_name TEXT,
    incident_id UUID,
    incident_title TEXT,
    incident_name TEXT,
    is_gang_zone BOOLEAN,
    emoji TEXT,
    is_surveillance BOOLEAN,
    is_narcotics_zone BOOLEAN,
    narcotics_traffickers JSONB,
    narcotics_drugs JSONB,
    created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        mz.id,
        mz.name,
        mz.description,
        mz.coordinates,
        mz.type,
        mz.color,
        mz.gang_id,
        g.name AS gang_name,
        mz.case_id,
        c.title AS case_title,
        c.title AS case_name,
        mz.incident_id,
        i.title AS incident_title,
        i.title AS incident_name,
        mz.is_gang_zone,
        mz.emoji,
        mz.is_surveillance,
        COALESCE(mz.is_narcotics_zone, false) AS is_narcotics_zone,
        COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                'id', t.id,
                'full_name', t.full_name,
                'alias', t.alias,
                'photo_url', t.photo_url,
                'status', t.status
            ) ORDER BY t.full_name)
            FROM public.narcotics_zone_traffickers nzt
            JOIN public.narcotics_traffickers t ON nzt.trafficker_id = t.id
            WHERE nzt.zone_id = mz.id
        ), '[]'::jsonb) AS narcotics_traffickers,
        COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
                'id', d.id,
                'name', d.name,
                'street_name', d.street_name,
                'category', d.category,
                'street_price', d.street_price
            ) ORDER BY d.name)
            FROM public.narcotics_zone_drugs nzd
            JOIN public.narcotics_drugs d ON nzd.drug_id = d.id
            WHERE nzd.zone_id = mz.id
        ), '[]'::jsonb) AS narcotics_drugs,
        mz.created_at
    FROM public.map_zones mz
    LEFT JOIN public.gangs g ON mz.gang_id = g.id
    LEFT JOIN public.cases c ON mz.case_id = c.id
    LEFT JOIN public.incidents i ON mz.incident_id = i.id
    WHERE mz.is_surveillance = false
       OR auth_is_gang_unit_member();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. RPC para guardar enlaces de Narcotraficantes y Drogas en una zona de mapa
DROP FUNCTION IF EXISTS public.save_narcotics_zone_links(UUID, UUID[], UUID[]);

CREATE OR REPLACE FUNCTION public.save_narcotics_zone_links(
    p_zone_id UUID,
    p_trafficker_ids UUID[] DEFAULT '{}',
    p_drug_ids UUID[] DEFAULT '{}'
) RETURNS VOID AS $$
DECLARE
    v_tid UUID;
    v_did UUID;
BEGIN
    IF NOT auth_is_gang_authorized() THEN RAISE EXCEPTION 'Access Denied'; END IF;

    DELETE FROM public.narcotics_zone_traffickers WHERE zone_id = p_zone_id;
    IF p_trafficker_ids IS NOT NULL THEN
        FOREACH v_tid IN ARRAY p_trafficker_ids LOOP
            INSERT INTO public.narcotics_zone_traffickers (zone_id, trafficker_id)
            VALUES (p_zone_id, v_tid)
            ON CONFLICT DO NOTHING;
        END LOOP;
    END IF;

    DELETE FROM public.narcotics_zone_drugs WHERE zone_id = p_zone_id;
    IF p_drug_ids IS NOT NULL THEN
        FOREACH v_did IN ARRAY p_drug_ids LOOP
            INSERT INTO public.narcotics_zone_drugs (zone_id, drug_id)
            VALUES (p_zone_id, v_did)
            ON CONFLICT DO NOTHING;
        END LOOP;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 7. RPC para vincular un interrogatorio con múltiples narcotraficantes
DROP FUNCTION IF EXISTS public.save_interrogation_traffickers(UUID, UUID[]);

CREATE OR REPLACE FUNCTION public.save_interrogation_traffickers(
    p_interrogation_id UUID,
    p_trafficker_ids UUID[] DEFAULT '{}'
) RETURNS VOID AS $$
DECLARE
    v_tid UUID;
BEGIN
    IF NOT auth_is_gang_authorized() THEN RAISE EXCEPTION 'Access Denied'; END IF;

    DELETE FROM public.narcotics_trafficker_interrogations WHERE interrogation_id = p_interrogation_id;
    IF p_trafficker_ids IS NOT NULL THEN
        FOREACH v_tid IN ARRAY p_trafficker_ids LOOP
            INSERT INTO public.narcotics_trafficker_interrogations (trafficker_id, interrogation_id)
            VALUES (v_tid, p_interrogation_id)
            ON CONFLICT DO NOTHING;
        END LOOP;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Permisos
GRANT EXECUTE ON FUNCTION public.create_map_zone TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_map_zone TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_map_zones TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_narcotics_zone_links TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_interrogation_traffickers TO authenticated;
