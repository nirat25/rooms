import Link from "next/link";
import { SignInForm } from "@/components/AuthForms";
import { AuthShell } from "./AuthShell";

/** The sign-in screen, shared by /signin and by "/" on an instance without the public site. */
export function SignInPage() {
  return (
    <AuthShell
      title="Sign in to your team"
      lines={[]}
      hostButton={false}
      footer={
        <span className="l">
          New here? <Link href="/signup">Create an account</Link>
        </span>
      }
    >
      <SignInForm />
    </AuthShell>
  );
}
