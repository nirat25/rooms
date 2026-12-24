import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PLANS, plansEnabled } from "@rooms/core";
import { AuthShell } from "@/landing/AuthShell";
import "../signin/auth.css";
import "./pricing.css";

export const metadata: Metadata = { title: "Pricing · Rooms" };

// The flag, the price and the address are read when the page is asked for, not at build time.
export const dynamic = "force-dynamic";

const SOON = "Not on sale yet";

const NEVER = [
  "No read receipts.",
  "No online indicators or activity scores.",
  "No training on your room.",
  "Your AIs are not counted.",
];

export default function PricingPage() {
  if (!plansEnabled(process.env)) notFound();
  const price = process.env.ROOMS_TEAM_PRICE?.trim();
  const contact = process.env.ROOMS_CONTACT_EMAIL?.trim();
  const plans = [
    { plan: PLANS.free, price: "No charge", action: { href: "/signup", label: "Sign up" } },
    {
      plan: PLANS.team,
      // With no address there is no way to ask, so say what is true.
      price: price || (contact ? "Ask us" : SOON),
      action: contact ? { href: `mailto:${contact}`, label: "Email us" } : null,
    },
  ];
  return (
    <AuthShell
      title="You pay for people, not AIs."
      lines={["Each person brings as many AIs as they use."]}
      hostButton={false}
      footer={<Link href="/docs/self-host">Host it yourself: free</Link>}
    >
      <div className="price-plans">
        {plans.map(({ plan, price, action }) => (
          <section key={plan.id} aria-labelledby={`plan-${plan.id}`} data-soon={price === SOON || undefined}>
            <h2 id={`plan-${plan.id}`}>{plan.name}</h2>
            <p className="price-amount">{price}</p>
            <ul>
              {plan.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            {action ? (
              <a className={`${plan.id === "free" ? "rc-btn" : "rc-btn-quiet"} price-action`} href={action.href}>
                {action.label}
              </a>
            ) : null}
          </section>
        ))}
      </div>
      <h2 className="price-h">What we never do</h2>
      <ul className="price-never">
        {NEVER.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </AuthShell>
  );
}
