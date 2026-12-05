import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

const jsonResponse = (body: Record<string, unknown>, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const { data, error } = await supabase.rpc('draw_prize');
    if (error || !Array.isArray(data) || data.length !== 1) {
      console.error('Prize draw failed', error);
      return jsonResponse({ error: 'The draw could not be completed.' }, 503);
    }

    const draw = data[0] as Record<string, unknown>;
    if (
      typeof draw.draw_id !== 'string' ||
      typeof draw.prize_key !== 'string' ||
      typeof draw.display_name !== 'string' ||
      typeof draw.probability !== 'number' && typeof draw.probability !== 'string'
    ) {
      console.error('Prize draw returned an unexpected result');
      return jsonResponse({ error: 'The draw could not be completed.' }, 503);
    }

    return jsonResponse({
      drawId: draw.draw_id,
      prizeKey: draw.prize_key,
      prizeName: draw.display_name,
      probability: Number(draw.probability),
    });
  } catch (error) {
    console.error('Prize draw request failed', error);
    return jsonResponse({ error: 'The draw could not be completed.' }, 500);
  }
});
