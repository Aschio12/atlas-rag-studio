"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ApiError, describe } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";
import { emailError, passwordError, passwordStrength } from "@/lib/validation";
import { cn } from "@/lib/utils";

type Errors = { email?: string; password?: string; name?: string; form?: string };

export function RegisterForm() {
  const { register } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const strength = passwordStrength(password);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found: Errors = {
      email: emailError(email) ?? undefined,
      password: passwordError(password, { requireStrength: true }) ?? undefined,
    };
    if (found.email || found.password) return setErrors(found);
    setErrors({});
    setBusy(true);
    try {
      await register({ email: email.trim(), password, displayName: name.trim() });
      router.replace(safeNext(params.get("next")));
    } catch (error) {
      setBusy(false);
      if (error instanceof ApiError && error.status === 409) {
        setErrors({ email: "An account with this email already exists. Try signing in." });
      } else if (error instanceof ApiError && error.status === 422) {
        const fields = { email: error.fieldErrors.email, password: error.fieldErrors.password, name: error.fieldErrors.display_name };
        setErrors({ ...fields, form: Object.values(fields).some(Boolean) ? undefined : describe(error).message });
      } else {
        setErrors({ form: describe(error).message });
      }
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
        <p className="text-sm text-muted">Then make a workspace and add your first documents.</p>
      </div>
      {errors.form ? (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
          {errors.form}
        </p>
      ) : null}
      <Field label="Your name" hint="Optional. Shown to teammates." error={errors.name}>
        <Input autoComplete="name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Email" error={errors.email}>
        <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <div className="flex flex-col gap-2">
        <Field label="Password" hint="At least 8 characters." error={errors.password}>
          <PasswordInput autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {password ? (
          <div className="flex items-center gap-2" aria-live="polite">
            <div aria-hidden className="flex flex-1 gap-1">
              {[1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1 flex-1 rounded-full",
                    i <= strength.score ? (strength.score >= 3 ? "bg-success" : "bg-warning") : "bg-surface-3",
                  )}
                />
              ))}
            </div>
            <span className="text-xs text-muted">{strength.label}</span>
          </div>
        ) : null}
      </div>
      <Button type="submit" size="lg" loading={busy}>
        Create account
      </Button>
      <p className="text-center text-sm text-muted">
        Already have one?{" "}
        <Link className="font-medium text-primary hover:underline" href="/login">
          Sign in
        </Link>
      </p>
    </form>
  );
}
