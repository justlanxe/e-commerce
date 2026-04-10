export const PHONE_E164_REGEX = /^\+[1-9]\d{1,14}$/;
export const PHONE_E164_MAX_DIGITS = 15;
export const PHONE_E164_MAX_LENGTH = PHONE_E164_MAX_DIGITS + 1;
export const PHONE_PH_LOCAL_DIGITS = 10;
export const PHONE_PH_E164_LENGTH = 13;
export const PHONE_PH_DISPLAY_MAX_LENGTH = 16;

export const PHONE_E164_HINT =
  "Use international format with country code (e.g., +639171234567).";

export const PHONE_E164_ERROR =
  "Please enter a valid phone number in international format (e.g., +639171234567).";

export const PHONE_PH_ERROR =
  "Please enter a valid PH mobile number (10 digits after +63).";

export function normalizePhoneInput(value: string): string {
  const raw = String(value || "").trim();
  if (!raw) return "";

  const hasLeadingPlus = raw.startsWith("+");
  const digitsOnly = raw.replace(/\D/g, "").slice(0, PHONE_E164_MAX_DIGITS);

  if (!digitsOnly) {
    return hasLeadingPlus ? "+" : "";
  }

  return hasLeadingPlus ? `+${digitsOnly}` : digitsOnly;
}

export function isValidPhoneE164(value: string): boolean {
  return PHONE_E164_REGEX.test(normalizePhoneInput(value));
}

export function sanitizePhoneE164Input(value: string): string {
  return normalizePhoneInput(value);
}

export function extractPhilippineLocalPhoneDigits(value: string): string {
  const digitsOnly = String(value || "").replace(/\D/g, "");
  let localDigits = digitsOnly;

  if (localDigits.startsWith("63")) {
    localDigits = localDigits.slice(2);
  }
  if (localDigits.startsWith("0")) {
    localDigits = localDigits.slice(1);
  }

  return localDigits.slice(0, PHONE_PH_LOCAL_DIGITS);
}

export function toPhilippineE164Phone(value: string): string {
  const localDigits = extractPhilippineLocalPhoneDigits(value);
  return localDigits ? `+63${localDigits}` : "";
}

export function isValidPhilippineE164Phone(value: string): boolean {
  return toPhilippineE164Phone(value).length === PHONE_PH_E164_LENGTH;
}

export function formatPhilippinePhoneDisplay(value: string): string {
  const localDigits = extractPhilippineLocalPhoneDigits(value);
  if (!localDigits) return "+63";

  const part1 = localDigits.slice(0, 3);
  const part2 = localDigits.slice(3, 7);
  const part3 = localDigits.slice(7, 10);

  let formatted = `+63 ${part1}`;
  if (part2) formatted += ` ${part2}`;
  if (part3) formatted += ` ${part3}`;

  return formatted;
}
