/*
# Create secure weighted prize draw system

1. Purpose
- Stores the prize catalog and the only backend-controlled winning probabilities.
- Creates a server-side cryptographically secure draw function so the browser never chooses a winner.
- Records each completed draw for auditability.

2. New Tables
- `public.prize_configurations`
  - `id`: stable row identifier.
  - `prize_key`: immutable machine key for each prize.
  - `display_name`: label shown to participants.
  - `probability`: winning probability from 0.00 to 100.00.
  - `is_eligible`: whether the prize can ever be selected; Neckband and Earbuds are permanently false.
  - `sort_order`: deterministic display and cumulative selection order.
  - timestamps: creation and last update times.
- `public.prize_draws`
  - `id`: unique draw identifier.
  - `prize_key`: selected prize key.
  - `probability_at_draw`: probability used for the selection.
  - `selected_at`: server timestamp for the completed draw.

3. Seeded Configuration
- Cable Protector: 30.00%
- Mobile Holder: 20.00%
- 3.5mm Wired Earphones: 20.00%
- Screen Guard: 15.00%
- Dust Protection Cover: 10.00%
- 65W Charging Cable: 5.00%
- Neckband: 0.00% and permanently excluded.
- Earbuds: 0.00% and permanently excluded.
- Eligible prizes total exactly 100.00%.

4. Security
- Both tables use row-level security and are not exposed to the anonymous browser client.
- The draw function is `SECURITY DEFINER`, uses a fixed search path, validates the configuration total, generates an unbiased cryptographically secure bucket, and records the result atomically.
- The admin configuration function requires an authenticated Supabase user whose immutable app metadata role is `admin`.
- The admin function accepts only the six eligible prize keys, rejects excluded prizes and invalid totals, and never permits changing eligibility.
- Anonymous and authenticated direct table access is denied; the public draw edge function uses the service role only for the controlled database function.

5. Important Notes
- The mandatory rules are used where the earlier percentage list conflicted with them: Cable Protector is 30.00% and Dust Protection Cover is 10.00%.
- Re-running this migration does not overwrite an existing administrator-configured probability.
*/

CREATE TABLE IF NOT EXISTS public.prize_configurations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prize_key text NOT NULL UNIQUE CHECK (prize_key IN ('screen_guard', 'charging_cable_65w', 'mobile_holder', 'wired_earphones_35mm', 'neckband', 'dust_protection_cover', 'earbuds', 'cable_protector')),
  display_name text NOT NULL,
  probability numeric(5,2) NOT NULL CHECK (probability >= 0 AND probability <= 100),
  is_eligible boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT excluded_prizes_cannot_be_eligible CHECK (
    (prize_key IN ('neckband', 'earbuds') AND is_eligible = false AND probability = 0)
    OR (prize_key NOT IN ('neckband', 'earbuds') AND is_eligible = true)
  )
);

CREATE TABLE IF NOT EXISTS public.prize_draws (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prize_key text NOT NULL REFERENCES public.prize_configurations(prize_key),
  probability_at_draw numeric(5,2) NOT NULL CHECK (probability_at_draw >= 0 AND probability_at_draw <= 100),
  selected_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.prize_configurations (prize_key, display_name, probability, is_eligible, sort_order)
VALUES
  ('screen_guard', 'Screen Guard', 15.00, true, 1),
  ('charging_cable_65w', '65W Charging Cable', 5.00, true, 2),
  ('mobile_holder', 'Mobile Holder', 20.00, true, 3),
  ('wired_earphones_35mm', '3.5mm Wired Earphones', 20.00, true, 4),
  ('neckband', 'Neckband', 0.00, false, 5),
  ('dust_protection_cover', 'Dust Protection Cover', 10.00, true, 6),
  ('earbuds', 'Earbuds', 0.00, false, 7),
  ('cable_protector', 'Cable Protector', 30.00, true, 8)
ON CONFLICT (prize_key) DO NOTHING;

ALTER TABLE public.prize_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prize_draws ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.prize_configurations FROM anon, authenticated;
REVOKE ALL ON TABLE public.prize_draws FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.prize_configurations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.prize_draws TO service_role;

DROP POLICY IF EXISTS "admin_select_prize_configurations" ON public.prize_configurations;
CREATE POLICY "admin_select_prize_configurations" ON public.prize_configurations FOR SELECT TO authenticated
USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

DROP POLICY IF EXISTS "admin_insert_prize_configurations" ON public.prize_configurations;
CREATE POLICY "admin_insert_prize_configurations" ON public.prize_configurations FOR INSERT TO authenticated
WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

DROP POLICY IF EXISTS "admin_update_prize_configurations" ON public.prize_configurations;
CREATE POLICY "admin_update_prize_configurations" ON public.prize_configurations FOR UPDATE TO authenticated
USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

DROP POLICY IF EXISTS "admin_delete_prize_configurations" ON public.prize_configurations;
CREATE POLICY "admin_delete_prize_configurations" ON public.prize_configurations FOR DELETE TO authenticated
USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

DROP POLICY IF EXISTS "admin_select_prize_draws" ON public.prize_draws;
CREATE POLICY "admin_select_prize_draws" ON public.prize_draws FOR SELECT TO authenticated
USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

DROP POLICY IF EXISTS "admin_insert_prize_draws" ON public.prize_draws;
CREATE POLICY "admin_insert_prize_draws" ON public.prize_draws FOR INSERT TO authenticated
WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

DROP POLICY IF EXISTS "admin_update_prize_draws" ON public.prize_draws;
CREATE POLICY "admin_update_prize_draws" ON public.prize_draws FOR UPDATE TO authenticated
USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

DROP POLICY IF EXISTS "admin_delete_prize_draws" ON public.prize_draws;
CREATE POLICY "admin_delete_prize_draws" ON public.prize_draws FOR DELETE TO authenticated
USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

CREATE OR REPLACE FUNCTION public.draw_prize()
RETURNS TABLE (draw_id uuid, prize_key text, display_name text, probability numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total numeric;
  v_bucket numeric;
  v_cumulative numeric := 0;
  v_random numeric;
  v_bytes bytea;
  v_selected_key text;
  v_selected_name text;
  v_selected_probability numeric;
  v_draw_id uuid;
  v_prize record;
BEGIN
  SELECT COALESCE(SUM(pc.probability), 0)
  INTO v_total
  FROM public.prize_configurations AS pc
  WHERE pc.is_eligible = true;

  IF v_total <> 100.00 THEN
    RAISE EXCEPTION 'Prize probabilities must total exactly 100.00';
  END IF;

  LOOP
    v_bytes := uuid_send(gen_random_uuid());
    v_random := get_byte(v_bytes, 0) * 16777216
      + get_byte(v_bytes, 1) * 65536
      + get_byte(v_bytes, 2) * 256
      + get_byte(v_bytes, 3);
    EXIT WHEN v_random < 4294960000;
  END LOOP;

  v_bucket := mod(v_random, 10000);

  FOR v_prize IN
    SELECT pc.prize_key, pc.display_name, pc.probability
    FROM public.prize_configurations AS pc
    WHERE pc.is_eligible = true AND pc.probability > 0
    ORDER BY pc.sort_order
  LOOP
    v_cumulative := v_cumulative + (v_prize.probability * 100);
    IF v_bucket < v_cumulative THEN
      v_selected_key := v_prize.prize_key;
      v_selected_name := v_prize.display_name;
      v_selected_probability := v_prize.probability;
      EXIT;
    END IF;
  END LOOP;

  IF v_selected_key IS NULL THEN
    RAISE EXCEPTION 'No prize could be selected from the active configuration';
  END IF;

  INSERT INTO public.prize_draws (prize_key, probability_at_draw)
  VALUES (v_selected_key, v_selected_probability)
  RETURNING id INTO v_draw_id;

  RETURN QUERY SELECT v_draw_id, v_selected_key, v_selected_name, v_selected_probability;
END;
$$;

REVOKE ALL ON FUNCTION public.draw_prize() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.draw_prize() TO service_role;

CREATE OR REPLACE FUNCTION public.update_prize_probabilities(p_probabilities jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allowed_keys constant text[] := ARRAY['screen_guard', 'charging_cable_65w', 'mobile_holder', 'wired_earphones_35mm', 'dust_protection_cover', 'cable_protector'];
  v_item jsonb;
  v_key text;
  v_probability numeric;
  v_total numeric;
  v_missing_key text;
BEGIN
  IF (auth.jwt() -> 'app_metadata' ->> 'role') <> 'admin' THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF jsonb_typeof(p_probabilities) <> 'array' OR jsonb_array_length(p_probabilities) <> 6 THEN
    RAISE EXCEPTION 'All six eligible prizes are required';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_probabilities)
  LOOP
    v_key := v_item ->> 'prize_key';
    v_probability := (v_item ->> 'probability')::numeric;

    IF v_key IS NULL OR NOT (v_key = ANY(v_allowed_keys)) THEN
      RAISE EXCEPTION 'Only eligible prizes may be configured';
    END IF;

    IF v_probability IS NULL OR v_probability < 0 OR v_probability > 100 OR round(v_probability, 2) <> v_probability THEN
      RAISE EXCEPTION 'Probabilities must be between 0.00 and 100.00';
    END IF;

    UPDATE public.prize_configurations
    SET probability = v_probability, updated_at = now()
    WHERE prize_key = v_key AND is_eligible = true;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Prize configuration is invalid';
    END IF;
  END LOOP;

  FOREACH v_missing_key IN ARRAY v_allowed_keys
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_probabilities) AS supplied(value)
      WHERE supplied.value ->> 'prize_key' = v_missing_key
    ) THEN
      RAISE EXCEPTION 'All six eligible prizes are required';
    END IF;
  END LOOP;

  SELECT COALESCE(SUM(pc.probability), 0)
  INTO v_total
  FROM public.prize_configurations AS pc
  WHERE pc.is_eligible = true;

  IF v_total <> 100.00 THEN
    RAISE EXCEPTION 'Prize probabilities must total exactly 100.00';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.prize_configurations
    WHERE prize_key IN ('neckband', 'earbuds') AND (is_eligible <> false OR probability <> 0)
  ) THEN
    RAISE EXCEPTION 'Neckband and Earbuds are permanently excluded';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.update_prize_probabilities(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_prize_probabilities(jsonb) TO authenticated;

CREATE INDEX IF NOT EXISTS prize_draws_selected_at_idx ON public.prize_draws (selected_at DESC);
