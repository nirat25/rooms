import Link from "next/link";
import { SignInForm } from "@/components/AuthForms";
import { AuthShell } from "./AuthShell";

/** The sign-in screen, shared by /signin and by "/" on an instance without the public site. */
export function SignInPage() {
  return (
    <AuthShell
      title="Sign in"
      lines={["Use your team's Rooms server."]}
      footer={
        <>
          <span className="l">
            New here? <Link href="/signup">Create an account</Link>
          </span>
          <span className="l">
            Or <a href="/docs/self-host">self-host your own.</a>
          </span>
        </>
      }
    >
      <SignInForm />
    </AuthShell>
  );
}
