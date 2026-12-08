import Link from "next/link";
import { SignInForm } from "@/components/AuthForms";
import { Page, linkClass } from "@/components/ui";

export default function SignInPage() {
  return (
    <Page title="Sign in" narrow>
      <SignInForm />
      <p className="text-sm">
        New here?{" "}
        <Link href="/signup" className={linkClass}>
          Create an account
        </Link>
      </p>
    </Page>
  );
}
