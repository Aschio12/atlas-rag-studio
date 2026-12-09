"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { DemoAccount } from "@/components/auth/demo-account";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { describe } from "@/lib/api/errors";
import { ApiError } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";
import { emailError, passwordError } from "@/lib/validation";

export function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = { email: emailError(email) ?? undefined, password: passwordError(password) ?? undefined };
    if (found.email || found.password) return setErrors(found);
    setErrors({});
    setBusy(true);
    try {
      await login(email.trim(), password);
      router.replace(safeNext(params.get("next")));
    } catch (error) {
      setBusy(false);
      if (error instanceof ApiError && error.status === 401) {
        setErrors({ form: "That email and password don't match. Check them and try again." });
      } else if (error instanceof ApiError && error.status === 422) {
        setErrors({ email: error.fieldErrors.email, password: error.fieldErrors.password, form: error.fieldErrors.email || error.fieldErrors.password ? undefined : describe(error).message });
      } else {
        setErrors({ form: describe(error).message });
      }
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
        <p className="text-sm text-muted">Sign in to your workspaces.</p>
      </div>
      <DemoAccount
        onUse={(demoEmail, demoPassword) => {
          setEmail(demoEmail);
          setPassword(demoPassword);
          setErrors({});
        }}
      />
      {errors.form ? (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
          {errors.form}
        </p>
      ) : null}
      <Field label="Email" error={errors.email}>
        <Input type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Password" error={errors.password}>
        <PasswordInput autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Button type="submit" size="lg" loading={busy}>
        Sign in
      </Button>
      <p className="text-center text-sm text-muted">
        New here?{" "}
        <Link className="font-medium text-primary hover:underline" href={`/register${params.get("next") ? `?next=${encodeURIComponent(params.get("next")!)}` : ""}`}>
          Create an account
        </Link>
      </p>
    </form>
  );
}
