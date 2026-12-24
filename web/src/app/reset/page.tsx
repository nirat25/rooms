import Link from "next/link";
import { AuthShell } from "@/landing/AuthShell";
import { getStore } from "@/server/store";
import { resetPersonId } from "./lookup";
import { ResetForm } from "./ResetForm";

export const metadata = { title: "Rooms: reset password", referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  const live = typeof token === "string" && (await resetPersonId(await getStore(), token)) !== null;
  return (
    <AuthShell
      title="Set a new password"
      lines={[]}
      hostButton={false}
      footer={
        <span className="l">
          <Link href="/signin">Sign in</Link>
        </span>
      }
    >
      {live ? <ResetForm token={token as string} /> : <p>This reset link is not valid or has expired.</p>}
    </AuthShell>
  );
}
