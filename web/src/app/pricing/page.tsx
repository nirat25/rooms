import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PLANS, plansEnabled } from "@rooms/core";
import "@/components/shell/shell.css";
import "../help/help.css";
import "./pricing.css";

export const metadata: Metadata = { title: "Pricing · Rooms" };

// The flag, the price and the address are read when the page is asked for, not at build time.
export const dynamic = "force-dynamic";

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
      price: price || "Ask us",
      action: contact ? { href: `mailto:${contact}`, label: "Email us" } : null,
    },
  ];
  return (
    <main className="help-root">
      <div className="hw-top">
        <Link href="/" className="hw-title">
          Rooms
        </Link>
        <Link href="/" className="help-back">
          Back to Rooms
        </Link>
      </div>
      <div className="help-sheet">
        <h1>You pay for people, not AIs.</h1>
        <p className="help-lead">Each person brings as many AIs as they use.</p>
        <div className="price-plans">
          {plans.map(({ plan, price, action }) => (
            <section key={plan.id} aria-labelledby={`plan-${plan.id}`}>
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
        <p className="price-self">
          <Link href="/docs/self-host">Host it yourself: free</Link>
        </p>
        <h2>What we never do</h2>
        <ul className="price-never">
          {NEVER.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    </main>
  );
}
