/*
# Fix secure random bucket arithmetic

1. Purpose
- Corrects the arithmetic used to turn the secure UUID bytes into a 32-bit random value.
- Casts each byte to numeric before multiplication so large byte values cannot overflow PostgreSQL's integer type.

2. Modified Functions
- `public.draw_prize()` now builds the random value as numeric and preserves the rejection-sampling and weighted selection rules.

3. Security
- The function remains `SECURITY DEFINER` with a fixed `search_path`.
- The random value still comes from the platform cryptographic UUID generator.
- No table permissions or winning probabilities are changed.
*/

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
    v_random := get_byte(v_bytes, 0)::numeric * 16777216
      + get_byte(v_bytes, 1)::numeric * 65536
      + get_byte(v_bytes, 2)::numeric * 256
      + get_byte(v_bytes, 3)::numeric;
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
