"use client";

import { useActionState, useState } from "react";
import { createTokenAction, type FormState } from "@/server/actions";
import { VENDORS, type Vendor } from "@rooms/core";
import { VENDOR_LABELS, buildMcpConfig } from "@/lib/mcp-config";
import { Messages } from "./ActionForm";
import { Field, buttonClass, inputClass, quietButtonClass } from "./ui";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={quietButtonClass}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
      }}
    >
      {copied ? "Copied" : label}
    </button>
  );
}

export function TokenForm({ team }: { team: string }) {
  const [state, formAction, pending] = useActionState(createTokenAction, {} as FormState);
  const created = state.token;
  const config = created ? buildMcpConfig(created.vendor as Vendor, created.url, created.value) : null;
  return (
    <div className="space-y-6">
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="team" value={team} />
        <div className="space-y-1">
          <label htmlFor="vendor" className="block text-sm font-medium">
            Vendor
          </label>
          <select id="vendor" name="vendor" required className={inputClass} defaultValue="claude-code">
            {VENDORS.map((v) => (
              <option key={v} value={v}>
                {VENDOR_LABELS[v]}
              </option>
            ))}
          </select>
        </div>
        <Field label="Machine" name="machine" hint="For example sam-mbp. It shows next to what this AI posts." />
        <Field label="Label (optional)" name="label" required={false} />
        {!created ? <Messages state={state} /> : null}
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Working…" : "Create token"}
        </button>
      </form>

      {created && config ? (
        <section aria-labelledby="new-token" className="space-y-3 rounded-md border border-stone-400 p-4 dark:border-stone-500">
          <h3 id="new-token" className="font-semibold">
            Your new token
          </h3>
          <p className="text-sm">Copy it now. It is shown only once and cannot be recovered.</p>
          <p className="break-all rounded bg-stone-200 p-2 font-mono text-sm text-stone-900" data-testid="token-value">
            {created.value}
          </p>
          <CopyButton value={created.value} label="Copy token" />
          <h4 className="pt-2 font-medium">Set up {VENDOR_LABELS[created.vendor as Vendor]}</h4>
          <p className="text-sm text-muted">{config.where}</p>
          <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded bg-stone-200 p-2 font-mono text-sm text-stone-900">
            {config.text}
          </pre>
          <CopyButton value={config.text} label="Copy config" />
        </section>
      ) : null}
    </div>
  );
}
