-- ============================================================================
-- FIX: Error "duplicate key value violates unique constraint users_email_partial_key"
-- al crear un nuevo usuario en Personnel (create_new_personnel)
-- ============================================================================
-- Causas resueltas:
-- 1. Si un usuario fue borrado anteriormente de public.users pero quedó huérfano
--    en auth.users, reutiliza ese registro de auth.users en lugar de intentar
--    insertarlo de nuevo y chocar con users_email_partial_key.
-- 2. Si el correo ya pertenece a un usuario activo en public.users (por ejemplo,
--    en otra división), devuelve un error claro en español en lugar del error
--    crudo de Postgres.
-- 3. Normaliza el correo electrónico con lower(trim(p_email)).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_new_personnel(
  p_email TEXT,
  p_password TEXT,
  p_nombre TEXT,
  p_apellido TEXT,
  p_no_placa TEXT,
  p_rango app_rank,
  p_rol app_role,
  p_fecha_ingreso TIMESTAMP WITH TIME ZONE,
  p_fecha_ultimo_ascenso TIMESTAMP WITH TIME ZONE,
  p_profile_image TEXT,
  p_divisions TEXT[] DEFAULT '{"Detective Bureau"}',
  p_rango_interno TEXT DEFAULT 'Auxiliar de Investigación',
  p_licenses TEXT[] DEFAULT '{}'
)
RETURNS VOID AS $$
DECLARE
  new_user_id UUID;
  existing_auth_id UUID;
  existing_public_id UUID;
  caller_id UUID;
  caller_role app_role;
  caller_allowed_divisions TEXT[];
  v_rol app_role := p_rol;
  v_divisions TEXT[] := COALESCE(p_divisions, '{"Detective Bureau"}');
  v_email TEXT := lower(trim(COALESCE(p_email, '')));
  is_admin BOOLEAN := false;
BEGIN
  IF v_email = '' THEN
    RAISE EXCEPTION 'El correo electrónico es obligatorio.';
  END IF;

  caller_id := auth.uid();

  -- Verificación de seguridad si la llamada proviene de un usuario autenticado
  IF caller_id IS NOT NULL THEN
    SELECT rol INTO caller_role FROM public.users WHERE id = caller_id;

    IF caller_role::TEXT IN ('Comisionado', 'Coordinador', 'Administrador') THEN
      is_admin := true;
    ELSE
      -- Comprobar si tiene delegación autorizada por un administrador
      SELECT allowed_divisions INTO caller_allowed_divisions
      FROM public.personnel_creator_delegations
      WHERE user_id = caller_id;

      IF FOUND THEN
        -- Rol de sistema forzado estrictamente a 'Ayudante'
        v_rol := 'Ayudante'::app_role;

        -- Validar que no asigne divisiones no permitidas
        IF v_divisions IS NOT NULL AND array_length(v_divisions, 1) > 0 THEN
          IF NOT (v_divisions <@ caller_allowed_divisions) THEN
            RAISE EXCEPTION 'No tienes autorización para asignar una o más de las divisiones indicadas.';
          END IF;
        ELSE
          v_divisions := caller_allowed_divisions;
        END IF;
      ELSE
        RAISE EXCEPTION 'No tienes permiso para crear personal en el sistema.';
      END IF;
    END IF;
  END IF;

  -- Comprobar si el correo ya existe en auth.users (índice users_email_partial_key)
  SELECT id INTO existing_auth_id
  FROM auth.users
  WHERE lower(email) = v_email
    AND deleted_at IS NULL
    AND COALESCE(is_sso_user, false) = false
  LIMIT 1;

  IF existing_auth_id IS NOT NULL THEN
    -- Comprobar si también existe en public.users (usuario activo)
    SELECT id INTO existing_public_id
    FROM public.users
    WHERE id = existing_auth_id OR lower(email) = v_email
    LIMIT 1;

    IF existing_public_id IS NOT NULL THEN
      RAISE EXCEPTION 'Ya existe un usuario registrado con el correo "%". Si ya pertenece a otra división, solicita a un administrador editar su perfil para añadirle esta división.', v_email;
    END IF;

    -- Registro huérfano en auth.users (de una eliminación anterior incompleta): reutilizarlo
    new_user_id := existing_auth_id;

    UPDATE auth.users
    SET
      email = v_email,
      encrypted_password = crypt(p_password, gen_salt('bf')),
      email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
      raw_app_meta_data = '{"provider": "email", "providers": ["email"]}'::jsonb,
      raw_user_meta_data = jsonb_build_object('nombre', p_nombre, 'apellido', p_apellido, 'no_placa', p_no_placa),
      updated_at = NOW()
    WHERE id = new_user_id;

    IF EXISTS (SELECT 1 FROM auth.identities WHERE user_id = new_user_id AND provider = 'email') THEN
      UPDATE auth.identities
      SET
        identity_data = format('{"sub": "%s", "email": "%s"}', new_user_id::text, v_email)::jsonb,
        updated_at = NOW()
      WHERE user_id = new_user_id AND provider = 'email';
    ELSE
      INSERT INTO auth.identities (
        id,
        user_id,
        identity_data,
        provider,
        provider_id,
        last_sign_in_at,
        created_at,
        updated_at
      )
      VALUES (
        gen_random_uuid(),
        new_user_id,
        format('{"sub": "%s", "email": "%s"}', new_user_id::text, v_email)::jsonb,
        'email',
        new_user_id::text,
        null,
        NOW(),
        NOW()
      );
    END IF;
  ELSE
    -- Verificar que tampoco exista un registro suelto en public.users con ese email
    SELECT id INTO existing_public_id
    FROM public.users
    WHERE lower(email) = v_email
    LIMIT 1;

    IF existing_public_id IS NOT NULL THEN
      RAISE EXCEPTION 'Ya existe un usuario registrado con el correo "%".', v_email;
    END IF;

    new_user_id := gen_random_uuid();

    -- 1. Insertar en auth.users
    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      recovery_sent_at,
      last_sign_in_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      email_change,
      email_change_token_new,
      recovery_token
    )
    VALUES (
      '00000000-0000-0000-0000-000000000000',
      new_user_id,
      'authenticated',
      'authenticated',
      v_email,
      crypt(p_password, gen_salt('bf')),
      NOW(),
      null,
      null,
      '{"provider": "email", "providers": ["email"]}'::jsonb,
      jsonb_build_object('nombre', p_nombre, 'apellido', p_apellido, 'no_placa', p_no_placa),
      NOW(),
      NOW(),
      '',
      '',
      '',
      ''
    );

    -- 2. Insertar en auth.identities
    INSERT INTO auth.identities (
      id,
      user_id,
      identity_data,
      provider,
      provider_id,
      last_sign_in_at,
      created_at,
      updated_at
    )
    VALUES (
      gen_random_uuid(),
      new_user_id,
      format('{"sub": "%s", "email": "%s"}', new_user_id::text, v_email)::jsonb,
      'email',
      new_user_id::text,
      null,
      NOW(),
      NOW()
    );
  END IF;

  -- 3. Insertar en public.users
  INSERT INTO public.users (
    id,
    email,
    nombre,
    apellido,
    no_placa,
    rango,
    rol,
    fecha_ingreso,
    profile_image,
    divisions,
    rango_interno,
    licenses
  )
  VALUES (
    new_user_id,
    v_email,
    p_nombre,
    p_apellido,
    p_no_placa,
    p_rango,
    v_rol,
    COALESCE(p_fecha_ingreso, NOW()),
    p_profile_image,
    v_divisions,
    COALESCE(NULLIF(trim(p_rango_interno), ''), 'Auxiliar de Investigación'),
    COALESCE(p_licenses, '{}')
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    rango = EXCLUDED.rango,
    rol = EXCLUDED.rol,
    fecha_ingreso = EXCLUDED.fecha_ingreso,
    profile_image = EXCLUDED.profile_image,
    nombre = EXCLUDED.nombre,
    apellido = EXCLUDED.apellido,
    no_placa = EXCLUDED.no_placa,
    divisions = EXCLUDED.divisions,
    rango_interno = EXCLUDED.rango_interno,
    licenses = EXCLUDED.licenses;

END;
$$ LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions;

GRANT EXECUTE ON FUNCTION public.create_new_personnel(TEXT, TEXT, TEXT, TEXT, TEXT, app_rank, app_role, TIMESTAMP WITH TIME ZONE, TIMESTAMP WITH TIME ZONE, TEXT, TEXT[], TEXT, TEXT[]) TO authenticated;
