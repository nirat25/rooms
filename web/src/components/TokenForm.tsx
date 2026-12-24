"use client";

import { useActionState } from "react";
import { createTokenAction, type FormState } from "@/server/actions";
import { VENDORS, type Vendor } from "@rooms/core";
import { VENDOR_LABELS, buildMcpConfig } from "@/lib/mcp-config";
import { CopyButton as SharedCopyButton, SubmitButton } from "@/ui";
import { Messages } from "./ActionForm";
import { Field, inputClass } from "./ui";

/** The shared copy button under the older `value` and `label` props that other screens pass. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  return <SharedCopyButton text={value} label={label} />;
}

export function TokenForm({ team }: { team: string }) {
  const [state, formAction, pending] = useActionState(createTokenAction, {} as FormState);
  const created = state.token;
  const config = created ? buildMcpConfig(created.vendor as Vendor, created.url, created.value) : null;
  return (
    <div className="space-y-6">
      <form action={formAction} className="max-w-md space-y-4">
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
        <SubmitButton pending={pending}>Create token</SubmitButton>
      </form>

      {created && config ? (
        <section key={created.value} aria-labelledby="new-token" className="rc-arrive space-y-3 rounded-2xl border-2 border-[var(--ink)] bg-[var(--sheet-card)] p-4">
          <h3 id="new-token" className="text-[17px] font-semibold">
            Your new token
          </h3>
          <p className="text-sm">Copy it now. It is shown only once and cannot be recovered.</p>
          <p className="break-all font-mono text-sm" data-testid="token-value">
            {created.value}
          </p>
          <CopyButton value={created.value} label="Copy token" />
          <h4 className="pt-4 font-semibold">Set up {VENDOR_LABELS[created.vendor as Vendor]}</h4>
          <p className="text-sm text-muted">{config.where}</p>
          <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-[var(--line)] p-3 font-mono text-sm">{config.text}</pre>
          <CopyButton value={config.text} label="Copy config" />
        </section>
      ) : null}
    </div>
  );
}
