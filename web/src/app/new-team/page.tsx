import { SignOutButton } from "@/components/AuthForms";
import { ActionForm } from "@/components/ActionForm";
import { DeleteAccount } from "@/components/DeleteAccount";
import { Field, linkClass } from "@/components/ui";
import { AuthShell } from "@/landing/AuthShell";
import { requirePerson } from "@/server/access";
import { createTeamAction } from "@/server/actions";
import "../signin/auth.css";

export default async function NewTeamPage() {
  const person = await requirePerson();
  return (
    <AuthShell
      title="Create your team"
      lines={["Next, make a room.", "Then plug in your AI."]}
      hostButton={false}
      footer={
        <>
          <span className="l">
            Signed in as {person.email}. <SignOutButton className={linkClass} />
          </span>
          <div className="mt-4">
            <DeleteAccount />
          </div>
        </>
      }
    >
      <ActionForm action={createTeamAction} submitLabel="Create team">
        <Field label="Team name" name="name" />
      </ActionForm>
    </AuthShell>
  );
}
