-- ============================================================================
-- MotoAtlas Studio v3.0 — Reforço de Segurança (RLS por Comitiva)
-- Substitui as políticas genéricas (USING true) por controlo estrito por trip_id.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.user_has_trip_access(target_trip_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.trips
    WHERE id = target_trip_id
      AND user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.trip_travelers
    WHERE trip_id = target_trip_id
      AND (
        user_id = auth.uid()
        OR lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
  );
$$;

-- 1. TRIPS
DROP POLICY IF EXISTS "Authenticated users manage trips" ON public.trips;
DROP POLICY IF EXISTS "trips_select_member" ON public.trips;
DROP POLICY IF EXISTS "trips_modify_owner" ON public.trips;

CREATE POLICY "trips_select_member" ON public.trips
  FOR SELECT TO authenticated
  USING (public.user_has_trip_access(id));

CREATE POLICY "trips_modify_owner" ON public.trips
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 2. STAGES
DROP POLICY IF EXISTS "Authenticated users manage stages" ON public.stages;
CREATE POLICY "stages_trip_access" ON public.stages
  FOR ALL TO authenticated
  USING (public.user_has_trip_access(trip_id))
  WITH CHECK (public.user_has_trip_access(trip_id));

-- 3. ROUTE_WAYPOINTS
DROP POLICY IF EXISTS "Authenticated users manage route_waypoints" ON public.route_waypoints;
CREATE POLICY "waypoints_trip_access" ON public.route_waypoints
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stages s
      WHERE s.id = route_waypoints.stage_id
        AND public.user_has_trip_access(s.trip_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.stages s
      WHERE s.id = route_waypoints.stage_id
        AND public.user_has_trip_access(s.trip_id)
    )
  );

-- 4. POIS
DROP POLICY IF EXISTS "Authenticated users manage pois" ON public.pois;
CREATE POLICY "pois_trip_access" ON public.pois
  FOR ALL TO authenticated
  USING (public.user_has_trip_access(trip_id))
  WITH CHECK (public.user_has_trip_access(trip_id));

-- 5. VAULT_DOCUMENTS
DROP POLICY IF EXISTS "Authenticated users manage vault_documents" ON public.vault_documents;
CREATE POLICY "vault_trip_access" ON public.vault_documents
  FOR ALL TO authenticated
  USING (public.user_has_trip_access(trip_id))
  WITH CHECK (public.user_has_trip_access(trip_id));

-- 6. ACCOMMODATIONS
DROP POLICY IF EXISTS "Authenticated users manage accommodations" ON public.accommodations;
CREATE POLICY "accommodations_trip_access" ON public.accommodations
  FOR ALL TO authenticated
  USING (public.user_has_trip_access(trip_id))
  WITH CHECK (public.user_has_trip_access(trip_id));

-- 7. TRIP_TRAVELERS
DROP POLICY IF EXISTS "Authenticated users manage trip_travelers" ON public.trip_travelers;
CREATE POLICY "travelers_trip_access" ON public.trip_travelers
  FOR ALL TO authenticated
  USING (public.user_has_trip_access(trip_id))
  WITH CHECK (public.user_has_trip_access(trip_id));

-- 8. STORAGE BUCKET (mototour-vault)
DROP POLICY IF EXISTS "Authenticated users upload vault files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users read vault files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users update vault files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users delete vault files" ON storage.objects;

CREATE POLICY "vault_storage_trip_scoped" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'mototour-vault'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.user_has_trip_access(((storage.foldername(name))[1])::uuid)
  )
  WITH CHECK (
    bucket_id = 'mototour-vault'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.user_has_trip_access(((storage.foldername(name))[1])::uuid)
  );
