import type { ReactNode } from "react";

export const inputClass =
  "block w-full rounded-md border border-stone-400 bg-transparent px-3 py-2 text-base dark:border-stone-500";
export const buttonClass =
  "inline-flex items-center justify-center rounded-md border border-foreground bg-foreground px-4 py-2 text-base font-medium text-background disabled:opacity-60";
export const quietButtonClass =
  "inline-flex items-center justify-center rounded-md border border-stone-400 px-3 py-1.5 text-sm dark:border-stone-500";
export const linkClass = "underline underline-offset-2";

export function Field({
  label,
  name,
  type = "text",
  autoComplete,
  hint,
  required = true,
  minLength,
  defaultValue,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  hint?: string;
  required?: boolean;
  minLength?: number;
  defaultValue?: string;
}) {
  const hintId = hint ? `${name}-hint` : undefined;
  return (
    <div className="space-y-1">
      <label htmlFor={name} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        defaultValue={defaultValue}
        aria-describedby={hintId}
        className={inputClass}
      />
      {hint ? (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Page({ title, children, narrow = false }: { title: string; children: ReactNode; narrow?: boolean }) {
  return (
    <main className={`mx-auto w-full flex-1 px-4 py-8 sm:px-6 ${narrow ? "max-w-md" : "max-w-3xl"}`}>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="space-y-10">{children}</div>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
