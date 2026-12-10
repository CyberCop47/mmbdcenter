export function normalizePhoneNumber(phone: string) {
  return phone.trim().replace(/^\+88\s*/, "");
}
