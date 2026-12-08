import { ActionForm } from "@/components/ActionForm";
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
    </Page>
  );
}
