export type PrizeKey =
  | 'screen_guard'
  | 'charging_cable_65w'
  | 'mobile_holder'
  | 'wired_earphones_35mm'
  | 'neckband'
  | 'dust_protection_cover'
  | 'earbuds'
  | 'cable_protector';

export type DrawResponse = {
  drawId: string;
  prizeKey: PrizeKey;
  prizeName: string;
  probability: number;
};

const prizeKeys: PrizeKey[] = [
  'screen_guard',
  'charging_cable_65w',
  'mobile_holder',
  'wired_earphones_35mm',
  'neckband',
  'dust_protection_cover',
  'earbuds',
  'cable_protector',
];

const isDrawResponse = (value: unknown): value is DrawResponse => {
  if (!value || typeof value !== 'object') return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.drawId === 'string' &&
    typeof candidate.prizeKey === 'string' &&
    prizeKeys.includes(candidate.prizeKey as PrizeKey) &&
    typeof candidate.prizeName === 'string' &&
    typeof candidate.probability === 'number'
  );
};

export const drawPrize = async (): Promise<DrawResponse> => {
  const response = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/draw-prize`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
    },
  );

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || !isDrawResponse(payload)) {
    throw new Error('The draw could not be completed.');
  }

  return payload;
};
