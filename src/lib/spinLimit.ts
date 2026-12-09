export const SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;

const STORAGE_KEY = 'prizedrop-spin-history-v1';
type SpinHistory = Record<string, number>;

export type SpinEligibility =
  | { allowed: true }
  | { allowed: false; expiresAt: number };

export type SpinReservation =
  | { allowed: true; reservedAt: number; expiresAt: number }
  | { allowed: false; expiresAt: number };

const validateMobileNumber = (mobileNumber: string): void => {
  if (!/^\d{10}$/.test(mobileNumber)) {
    throw new Error('Enter a valid 10-digit mobile number.');
  }
};

const readHistory = (): SpinHistory => {
  const storedHistory = localStorage.getItem(STORAGE_KEY);
  if (storedHistory === null) return {};

  let parsedHistory: unknown;
  try {
    parsedHistory = JSON.parse(storedHistory);
  } catch {
    throw new Error('Saved spin history could not be read. Clear this site’s local storage and try again.');
  }

  if (!parsedHistory || typeof parsedHistory !== 'object' || Array.isArray(parsedHistory)) {
    throw new Error('Saved spin history has an invalid format. Clear this site’s local storage and try again.');
  }

  const history: SpinHistory = {};
  for (const [mobileNumber, timestamp] of Object.entries(parsedHistory)) {
    if (!/^\d{10}$/.test(mobileNumber) || typeof timestamp !== 'number' || !Number.isSafeInteger(timestamp) || timestamp < 0) {
      throw new Error('Saved spin history has invalid entries. Clear this site’s local storage and try again.');
    }

    history[mobileNumber] = timestamp;
  }

  return history;
};

const pruneExpiredEntries = (history: SpinHistory, now: number): boolean => {
  let changed = false;

  for (const [mobileNumber, timestamp] of Object.entries(history)) {
    if (timestamp <= now && now - timestamp >= SPIN_COOLDOWN_MS) {
      delete history[mobileNumber];
      changed = true;
    }
  }

  return changed;
};

const writeHistory = (history: SpinHistory): void => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
};

const readAndPruneHistory = (now: number): SpinHistory => {
  const history = readHistory();
  if (pruneExpiredEntries(history, now)) writeHistory(history);
  return history;
};

export const cleanupExpiredSpins = (now = Date.now()): void => {
  readAndPruneHistory(now);
};

export const checkSpinEligibility = (mobileNumber: string, now = Date.now()): SpinEligibility => {
  validateMobileNumber(mobileNumber);
  const history = readAndPruneHistory(now);
  const lastSpinAt = history[mobileNumber];

  if (lastSpinAt === undefined || lastSpinAt + SPIN_COOLDOWN_MS <= now) {
    return { allowed: true };
  }

  return { allowed: false, expiresAt: lastSpinAt + SPIN_COOLDOWN_MS };
};

export const reserveSpin = (mobileNumber: string, now = Date.now()): SpinReservation => {
  validateMobileNumber(mobileNumber);
  const history = readAndPruneHistory(now);
  const lastSpinAt = history[mobileNumber];

  if (lastSpinAt !== undefined && lastSpinAt + SPIN_COOLDOWN_MS > now) {
    return { allowed: false, expiresAt: lastSpinAt + SPIN_COOLDOWN_MS };
  }

  history[mobileNumber] = now;
  writeHistory(history);
  return { allowed: true, reservedAt: now, expiresAt: now + SPIN_COOLDOWN_MS };
};

export const releaseSpinReservation = (mobileNumber: string, reservedAt: number): void => {
  validateMobileNumber(mobileNumber);
  const history = readHistory();
  if (history[mobileNumber] !== reservedAt) return;

  delete history[mobileNumber];
  writeHistory(history);
};
