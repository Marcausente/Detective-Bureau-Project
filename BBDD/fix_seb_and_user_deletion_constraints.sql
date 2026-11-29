-- ==============================================================================
-- FIX SEB OPERATIONS AND USER DELETION FOREIGN KEY CONSTRAINTS
-- Permite eliminar personal / agentes que pertenezcan o hayan creado operaciones
-- en la división SEB (Special Enforcement Bureau) u otros módulos recientes.
-- ==============================================================================

-- 1. Actualizar la restricción de clave foránea en seb_operations (created_by -> ON DELETE SET NULL)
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

-- 2. Actualizar y robustecer la función delete_personnel
DROP FUNCTION IF EXISTS public.delete_personnel(uuid);

CREATE OR REPLACE FUNCTION public.delete_personnel(target_user_id UUID)
RETURNS VOID AS $$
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

  -- F. Eliminar de auth.users (lo que en cascada elimina el registro en public.users)
  DELETE FROM auth.users WHERE id = target_user_id;

  -- G. Garantizar eliminación en public.users por si no existiera cascada directa
  DELETE FROM public.users WHERE id = target_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.delete_personnel(UUID) TO authenticated, service_role;
