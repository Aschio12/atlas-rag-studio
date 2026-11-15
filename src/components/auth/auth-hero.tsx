import { Logo } from "@/components/brand-logo";

/** The left half of the sign-in screens: the product in one glance. Decorative, hidden from screen readers. */
export function AuthHero() {
  return (
    <div className="relative hidden flex-col justify-between overflow-hidden bg-shell p-10 text-shell-text lg:flex">
      <div aria-hidden className="orb absolute -top-20 -right-16 size-72 opacity-80" />
      <div aria-hidden className="orb absolute -bottom-24 -left-10 size-56 opacity-50" />
      <Logo className="relative" />
      <div className="relative flex flex-col gap-8">
        <h2 className="max-w-md text-4xl font-semibold tracking-tight text-balance">
          Ask your documents anything. <span className="text-accent">See why it answered that.</span>
        </h2>
        <div aria-hidden className="glass flex max-w-sm flex-col gap-3 rounded-xl p-4 text-sm shadow-float">
          <p className="self-end rounded-lg bg-primary px-3 py-2 text-primary-ink">How long do refunds take?</p>
          <p className="rounded-lg bg-shell-raised/80 px-3 py-2">
            Refunds are returned within 5 to 10 business days{" "}
            <span className="rounded bg-accent px-1.5 py-0.5 text-xs font-semibold text-accent-ink">S1</span>
          </p>
          <p className="text-xs text-shell-muted">billing.md · Refunds · matched by keyword and meaning</p>
        </div>
      </div>
      <p className="relative text-xs text-shell-muted">Hybrid search, agents and graphs, with every step visible.</p>
    </div>
  );
}
