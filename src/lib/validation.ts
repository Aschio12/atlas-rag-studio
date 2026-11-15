export const PASSWORD_MIN = 8;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** An error message for an email, or null when it looks fine. The engine has the final say. */
export function emailError(value: string): string | null {
  const v = value.trim();
  if (!v) return "Enter your email address.";
  if (v.length > 320 || !EMAIL.test(v)) return "Enter a valid email address, like ada@example.com.";
  return null;
}

export function passwordError(value: string, { requireStrength = false } = {}): string | null {
  if (!value) return "Enter your password.";
  if (requireStrength && value.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  return null;
}

export type Strength = { score: 0 | 1 | 2 | 3 | 4; label: string };

/** A rough strength hint for the register form: length and variety, nothing clever. */
export function passwordStrength(value: string): Strength {
  if (!value) return { score: 0, label: "" };
  let score = 0;
  if (value.length >= PASSWORD_MIN) score += 1;
  if (value.length >= 12) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;
  const clamped = Math.min(score, 4) as Strength["score"];
  return { score: clamped, label: ["Too short", "Weak", "Fair", "Good", "Strong"][clamped]! };
}

export function nameError(value: string, what = "name"): string | null {
  const v = value.trim();
  if (!v) return `Give it a ${what}.`;
  if (v.length > 120) return `Keep the ${what} under 120 characters.`;
  return null;
}
