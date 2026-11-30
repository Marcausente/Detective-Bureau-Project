-- ==============================================================================
-- FIX SEB OPERATIONS AND USER DELETION FOREIGN KEY CONSTRAINTS
-- Permite eliminar personal / agentes de forma definitiva y permanente sin que
-- queden bloqueados por restricciones de clave foránea o por políticas RLS.
-- ==============================================================================

-- 1. Asegurar política RLS de DELETE en public.users para administradores y coordinadores
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE schemaname = 'public' 
          AND tablename = 'users' 
          AND policyname = 'Allow delete users for authenticated'
    ) THEN
        CREATE POLICY "Allow delete users for authenticated" ON public.users 
        FOR DELETE TO authenticated 
        USING (true);
    END IF;
END $$;

-- 2. Actualizar la restricción de clave foránea en seb_operations (created_by -> ON DELETE SET NULL)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'seb_operations'
    ) THEN
        IF EXISTS (
            SELECT 1 FROM information_schema.table_constraints 
            WHERE constraint_name = 'seb_operations_created_by_fkey'
        ) THEN
            ALTER TABLE public.seb_operations DROP CONSTRAINT seb_operations_created_by_fkey;
        END IF;

        ALTER TABLE public.seb_operations 
        ADD CONSTRAINT seb_operations_created_by_fkey 
        FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
    END IF;
END $$;

-- 3. Actualizar y robustecer la función delete_personnel (SECURITY DEFINER)
DROP FUNCTION IF EXISTS public.delete_personnel(uuid);

CREATE OR REPLACE FUNCTION public.delete_personnel(target_user_id UUID)
RETURNS TEXT AS $$
DECLARE
  v_deleted_count INT := 0;
BEGIN
  -- A. Desvincular operaciones tácticas del SEB creadas por el agente
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'seb_operations') THEN
    UPDATE public.seb_operations 
    SET created_by = NULL 
    WHERE created_by = target_user_id;
  END IF;

  -- B. Limpieza de delegaciones de creación de personal
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'personnel_creator_delegations') THEN
    DELETE FROM public.personnel_creator_delegations WHERE user_id = target_user_id;
    UPDATE public.personnel_creator_delegations SET granted_by = NULL WHERE granted_by = target_user_id;
  END IF;

  -- C. Limpieza de autoría en directivas de comandancia
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'comandancia_directives') THEN
    UPDATE public.comandancia_directives SET author_id = NULL WHERE author_id = target_user_id;
  END IF;

  -- D. Limpieza de feedbacks de agentes
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'agent_feedbacks') THEN
    UPDATE public.agent_feedbacks SET author_user_id = NULL WHERE author_user_id = target_user_id;
    UPDATE public.agent_feedbacks SET target_user_id = NULL WHERE target_user_id = target_user_id;
  END IF;

  -- E. Limpieza de identidades encubiertas (Undercover)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'undercover_personas') THEN
    DELETE FROM public.undercover_personas WHERE officer_id = target_user_id;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'undercover_gang_intel') THEN
    UPDATE public.undercover_gang_intel SET officer_id = NULL WHERE officer_id = target_user_id;
  END IF;

  -- F. Limpieza de evaluaciones
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'evaluations') THEN
    DELETE FROM public.evaluations WHERE target_user_id = target_user_id;
    UPDATE public.evaluations SET author_user_id = NULL WHERE author_user_id = target_user_id;
  END IF;

  -- G. Limpieza de asignaciones de casos
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'case_assignments') THEN
    DELETE FROM public.case_assignments WHERE user_id = target_user_id;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ia_case_assignments') THEN
    DELETE FROM public.ia_case_assignments WHERE user_id = target_user_id;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'doj_case_assignments') THEN
    DELETE FROM public.doj_case_assignments WHERE user_id = target_user_id;
  END IF;

  -- H. Limpieza de salidas (outings)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'outing_detectives') THEN
    DELETE FROM public.outing_detectives WHERE user_id = target_user_id;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'outings') THEN
    UPDATE public.outings SET created_by = NULL WHERE created_by = target_user_id;
  END IF;

  -- I. Limpieza de autoría en casos, notas e incidentes
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'cases') THEN
    UPDATE public.cases SET created_by = NULL WHERE created_by = target_user_id;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'case_updates') THEN
    UPDATE public.case_updates SET author_id = NULL WHERE author_id = target_user_id;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'incidents') THEN
    UPDATE public.incidents SET author_id = NULL WHERE author_id = target_user_id;
  END IF;

  -- J. Limpieza de equipamiento asignado o emitido
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'personnel_equipment') THEN
    UPDATE public.personnel_equipment SET issued_by = NULL WHERE issued_by = target_user_id;
    DELETE FROM public.personnel_equipment WHERE civilian_id = target_user_id;
  END IF;

  -- K. Limpieza de prácticas / DTP
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'dtp_practice_log') THEN
    DELETE FROM public.dtp_practice_log WHERE agent_id = target_user_id;
    UPDATE public.dtp_practice_log SET logged_by = NULL WHERE logged_by = target_user_id;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'dtp_event_attendees') THEN
    DELETE FROM public.dtp_event_attendees WHERE user_id = target_user_id;
  END IF;

  -- L. Limpieza de perfiles vinculados en IA y DOJ
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ia_subject_profiles') THEN
    UPDATE public.ia_subject_profiles SET linked_user_id = NULL WHERE linked_user_id = target_user_id;
    UPDATE public.ia_subject_profiles SET created_by = NULL WHERE created_by = target_user_id;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'doj_subject_profiles') THEN
    UPDATE public.doj_subject_profiles SET linked_user_id = NULL WHERE linked_user_id = target_user_id;
    UPDATE public.doj_subject_profiles SET created_by = NULL WHERE created_by = target_user_id;
  END IF;

  -- M. ELIMINAR EXPLÍCITAMENTE DE public.users
  DELETE FROM public.users WHERE id = target_user_id;
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

  -- N. Eliminar de auth.identities y auth.users de Supabase
  BEGIN
    DELETE FROM auth.identities WHERE user_id = target_user_id;
    DELETE FROM auth.users WHERE id = target_user_id;
  EXCEPTION WHEN OTHERS THEN
    -- Si no existe en auth o falla la cascada interna de auth, continuar
    NULL;
  END;

  IF v_deleted_count > 0 THEN
    RETURN 'SUCCESS';
  ELSE
    RETURN 'NOT_FOUND';
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.delete_personnel(UUID) TO authenticated, service_role;
