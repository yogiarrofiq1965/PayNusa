import bcrypt from "bcryptjs";

const PIN_SALT_ROUNDS = 12;
export const MAX_PIN_ATTEMPTS = 5;
export const PIN_LOCKOUT_MINUTES = 15;

export function isValidPinFormat(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export async function hashTransactionPin(pin: string): Promise<string> {
  if (!isValidPinFormat(pin)) {
    throw new Error("PIN keamanan transaksi harus terdiri dari 6 digit angka.");
  }
  return bcrypt.hash(pin, PIN_SALT_ROUNDS);
}

export async function verifyTransactionPin(
  pin: string,
  storedHash: string | null | undefined
): Promise<boolean> {
  if (!storedHash || !isValidPinFormat(pin)) return false;
  return bcrypt.compare(pin, storedHash);
}

export function evaluatePinLockout(
  failedAttempts: number,
  lockedUntil: string | null
): { isLocked: boolean; remainingMinutes: number } {
  if (!lockedUntil) {
    return { isLocked: false, remainingMinutes: 0 };
  }
  const lockDate = new Date(lockedUntil).getTime();
  const diffMs = lockDate - Date.now();
  if (diffMs <= 0) {
    return { isLocked: false, remainingMinutes: 0 };
  }
  return {
    isLocked: true,
    remainingMinutes: Math.ceil(diffMs / 60000),
  };
}

export function nextPinLockoutState(currentAttempts: number): {
  pin_failed_attempts: number;
  pin_locked_until: string | null;
  locked: boolean;
} {
  const nextAttempts = currentAttempts + 1;
  if (nextAttempts >= MAX_PIN_ATTEMPTS) {
    const lockedUntil = new Date(
      Date.now() + PIN_LOCKOUT_MINUTES * 60 * 1000
    ).toISOString();
    return {
      pin_failed_attempts: nextAttempts,
      pin_locked_until: lockedUntil,
      locked: true,
    };
  }
  return {
    pin_failed_attempts: nextAttempts,
    pin_locked_until: null,
    locked: false,
  };
}
