import Link from "next/link";
import { SignUpForm } from "@/components/AuthForms";
import { Page, linkClass } from "@/components/ui";

export default function SignUpPage() {
  return (
    <Page title="Create an account" narrow>
      <SignUpForm />
      <p className="text-sm">
        Already have an account?{" "}
        <Link href="/signin" className={linkClass}>
          Sign in
        </Link>
      </p>
    </Page>
  );
}
