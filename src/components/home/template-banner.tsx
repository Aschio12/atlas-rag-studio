"use client";

import { Search, Sparkles } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { searchTemplates, STRATEGY_LABEL, type ProjectTemplate } from "@/lib/templates";

/** "Start instantly with templates": search the starter presets and begin a project from one. */
export function TemplateBanner({ onPick }: { onPick: (template: ProjectTemplate) => void }) {
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState(false);
  const resultsId = useId();
  const results = searchTemplates(query).slice(0, 4);

  return (
    <section aria-labelledby={`${resultsId}-title`} className="relative overflow-hidden rounded-xl bg-shell p-6 text-shell-text sm:p-8">
      <div aria-hidden className="orb absolute -top-10 -right-8 size-40 opacity-60" />
      <div className="relative flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <h2 id={`${resultsId}-title`} className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            Start instantly with <span className="text-accent">templates</span>
            <Sparkles aria-hidden className="size-5 text-accent" />
          </h2>
          <p className="max-w-md text-sm text-shell-muted">
            Pick the kind of documents you have. The settings that suit them are filled in for you.
          </p>
        </div>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setSearched(true);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <label className="relative flex-1">
            <span className="sr-only">Search templates</span>
            <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-shell-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearched(true);
              }}
              placeholder="Try “contracts”, “faq” or “csv”"
              aria-controls={resultsId}
              className="h-11 w-full rounded-md border border-shell-border bg-shell-raised pr-3 pl-9 text-sm text-shell-text placeholder:text-shell-muted focus-visible:outline-2 focus-visible:outline-accent"
            />
          </label>
          <Button type="submit" variant="accent" size="lg" className="h-11">
            Search
          </Button>
        </form>
        <div id={resultsId} aria-live="polite">
          {searched || query ? (
            results.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {results.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => onPick(t)}
                      className="flex flex-col items-start rounded-lg border border-shell-border bg-shell-raised px-3.5 py-2.5 text-left transition-colors hover:border-accent"
                    >
                      <span className="text-sm font-medium">{t.name}</span>
                      <span className="text-xs text-shell-muted">{STRATEGY_LABEL[t.strategy]}{t.graph ? " + graph" : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-shell-muted">No template matches “{query}”. Start with a blank project instead.</p>
            )
          ) : (
            <p className="text-xs text-shell-muted">Six templates: support, contracts, documentation, meeting notes, research and tables.</p>
          )}
        </div>
      </div>
    </section>
  );
}
