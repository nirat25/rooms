import Link from "next/link";
import { SignUpForm } from "@/components/AuthForms";
import { AuthShell } from "@/landing/AuthShell";

export const metadata = { title: "Rooms: create an account" };

/** Only an authorization request of this app may follow sign-up; anything else goes home. */
const safeNext = (v: string | string[] | undefined): string => (typeof v === "string" && /^\/oauth\/authorize\?[^\s]*$/.test(v) ? v : "/");

export default async function SignUpPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const email = typeof sp.email === "string" ? sp.email.trim() : "";
  const invite = typeof sp.invite === "string" ? sp.invite : "";
  return (
    <AuthShell
      title="Create an account"
      lines={["Then make a team.", "Then plug in your AI."]}
      footer={
        <>
          <span className="l">
            Already have an account? <Link href="/signin">Sign in</Link>
          </span>
          <span className="l">
            Or <a href="/docs/self-host">self-host your own.</a>
          </span>
        </>
      }
    >
      <SignUpForm next={next} defaultEmail={email} invite={invite} />
    </AuthShell>
  );
}
