export const ADMIN_PASSWORD_MIN_LENGTH = 8;
export const ADMIN_NAME_MIN_LENGTH = 2;
export const ADMIN_NAME_MAX_LENGTH = 60;

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export interface AdminAccountInput {
  displayName: string;
  email: string;
  password: string;
}

export type AdminAccountField = keyof AdminAccountInput;

export type AdminAccountValidation =
  | { ok: true; value: AdminAccountInput }
  | { ok: false; errors: Partial<Record<AdminAccountField, string>> };

/** Shared by the modal (instant feedback) and the API route (authoritative). */
export function validateAdminAccount(raw: unknown): AdminAccountValidation {
  const obj =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const displayName = typeof obj.displayName === 'string' ? obj.displayName.trim() : '';
  const email = typeof obj.email === 'string' ? obj.email.trim().toLowerCase() : '';
  const password = typeof obj.password === 'string' ? obj.password : '';

  const errors: Partial<Record<AdminAccountField, string>> = {};

  if (displayName.length < ADMIN_NAME_MIN_LENGTH) {
    errors.displayName = `Nama minimal ${ADMIN_NAME_MIN_LENGTH} karakter.`;
  } else if (displayName.length > ADMIN_NAME_MAX_LENGTH) {
    errors.displayName = `Nama maksimal ${ADMIN_NAME_MAX_LENGTH} karakter.`;
  }

  if (!EMAIL_RE.test(email)) {
    errors.email = 'Format email tidak valid.';
  }

  if (password.length < ADMIN_PASSWORD_MIN_LENGTH) {
    errors.password = `Kata sandi minimal ${ADMIN_PASSWORD_MIN_LENGTH} karakter.`;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, value: { displayName, email, password } };
}
