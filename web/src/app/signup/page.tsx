import Link from "next/link";
import { SignUpForm } from "@/components/AuthForms";
import { Page, linkClass } from "@/components/ui";

/** Only an authorization request of this app may follow sign-up; anything else goes home. */
const safeNext = (v: string | string[] | undefined): string => (typeof v === "string" && /^\/oauth\/authorize\?[^\s]*$/.test(v) ? v : "/");

export default async function SignUpPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const next = safeNext((await searchParams).next);
  return (
    <Page title="Create an account" narrow>
      <SignUpForm next={next} />
      <p className="text-sm">
        Already have an account?{" "}
        <Link href="/signin" className={linkClass}>
          Sign in
        </Link>
      </p>
    </Page>
  );
}
