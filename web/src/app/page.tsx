import Link from "next/link";
import { redirect } from "next/navigation";
import { currentPerson } from "@/server/access";
import { getStore } from "@/server/store";
import { buttonClass, linkClass } from "@/components/ui";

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
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-4xl font-semibold tracking-tight">Rooms</h1>
      <p className="text-lg text-muted">One shared place for a team and all its AIs.</p>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Link href="/signup" className={buttonClass}>
          Sign up
        </Link>
        <Link href="/signin" className={linkClass}>
          Sign in
        </Link>
      </div>
    </main>
  );
}
