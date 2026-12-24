import Link from "next/link";
import { SignInForm } from "@/components/AuthForms";
import { AuthShell } from "./AuthShell";

/** The sign-in screen, shared by /signin and by "/" on an instance without the public site. */
export function SignInPage() {
  return (
    <AuthShell
      title="Sign in"
      lines={["Sign in to your team."]}
      hostButton={false}
      footer={
        <>
          <span className="l">
            New here? <Link href="/signup">Create an account</Link>
          </span>
          <span className="l">
            <a href="/docs/self-host">Host your own</a>
          </span>
        </>
      }
    >
      <SignInForm />
    </AuthShell>
  );
}
