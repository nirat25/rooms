import { redirect } from "next/navigation";
import { Landing } from "@/landing/Landing";
import { requestOrigin } from "@/landing/origin";
import { SignInPage } from "@/landing/SignInPage";
import { isPublicSite } from "@/lib/site";
import { currentPerson } from "@/server/access";
import { getStore } from "@/server/store";

export default async function Home() {
  const person = await currentPerson();
  if (person) {
    const store = await getStore();
    const memberships = await store.listMemberships({ personId: person.id });
    for (const m of memberships) {
      const team = await store.getTeam(m.teamId);
      if (team) redirect(`/t/${team.slug}`);
    }
    redirect("/new-team");
  }
  // Signed out. The public site shows the landing page; a team's own instance shows sign-in.
  if (isPublicSite()) return <Landing origin={await requestOrigin()} />;
  return <SignInPage />;
}
