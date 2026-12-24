import { ActionForm } from "@/components/ActionForm";
import { DeleteAccount } from "@/components/DeleteAccount";
import { Field, Page } from "@/components/ui";
import { requirePerson } from "@/server/access";
import { createTeamAction } from "@/server/actions";

export default async function NewTeamPage() {
  await requirePerson();
  return (
    <Page title="Create your team" narrow>
      <ActionForm action={createTeamAction} submitLabel="Create team">
        <Field label="Team name" name="name" />
      </ActionForm>
      <div className="mt-10">
        <DeleteAccount />
      </div>
    </Page>
  );
}
