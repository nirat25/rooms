import { SignInPage } from "@/landing/SignInPage";

export const metadata = { title: "Rooms: sign in" };

export default async function Page({ searchParams }: { searchParams: Promise<{ changed?: string }> }) {
  const { changed } = await searchParams;
  return <SignInPage notice={changed ? "Password changed. Sign in again." : undefined} />;
}
