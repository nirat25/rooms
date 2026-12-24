import { CreateAccountLink, SignInForm } from "@/components/AuthForms";
import { AuthShell } from "./AuthShell";

/** The sign-in screen, shared by /signin and by "/" on an instance without the public site. */
export function SignInPage({ notice }: { notice?: string }) {
  return (
    <AuthShell
      title="Sign in to your team"
      lines={[]}
      hostButton={false}
      footer={
        <span className="l">
          New here? <CreateAccountLink />
        </span>
      }
    >
      {notice ? <p role="status">{notice}</p> : null}
      <SignInForm />
    </AuthShell>
  );
}
