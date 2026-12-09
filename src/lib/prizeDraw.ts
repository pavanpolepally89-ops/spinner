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

export const drawPrize = async (): Promise<DrawResponse> => {
  const eligiblePrizes: Array<{
    prizeKey: PrizeKey;
    prizeName: string;
    probability: number;
  }> = [
    { prizeKey: 'screen_guard', prizeName: 'Screen Guard', probability: 15 },
    { prizeKey: 'charging_cable_65w', prizeName: '65W Charging Cable', probability: 5 },
    { prizeKey: 'mobile_holder', prizeName: 'Mobile Holder', probability: 20 },
    { prizeKey: 'wired_earphones_35mm', prizeName: '3.5mm Wired Earphones', probability: 20 },
    { prizeKey: 'dust_protection_cover', prizeName: 'Dust Protection Cover', probability: 10 },
    { prizeKey: 'cable_protector', prizeName: 'Cable Protector', probability: 30 },
  ];

  const roll = Math.random() * 100;
  let cumulativeProbability = 0;
  const prize = eligiblePrizes.find((candidate) => {
    cumulativeProbability += candidate.probability;
    return roll < cumulativeProbability;
  }) ?? eligiblePrizes[eligiblePrizes.length - 1];

  return {
    drawId: `draw-${crypto.randomUUID()}`,
    ...prize,
  };
};
