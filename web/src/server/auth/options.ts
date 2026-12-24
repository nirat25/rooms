import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { TOO_MANY_TRIES } from "@/lib/rate-limit-message";
import { clientAddress, limit } from "../rate-limit";
import { isDeletedAccount } from "../account";
import { getStore } from "../store";
import { verifyPassword } from "./password";

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  pages: { signIn: "/signin" },
  providers: [
    CredentialsProvider({
      name: "Email and password",
      credentials: { email: {}, password: {} },
      async authorize(credentials, req) {
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;
        // Address first: someone already stopped there must not use up the email's tries.
        // The strict count is per email and address, so a stranger cannot lock an account from elsewhere.
        // With no known address everyone would share one count, so only the email counts.
        const address = clientAddress(req?.headers);
        const allowed =
          (address === "unknown" || (await limit("signInAddress", address)).allowed) &&
          (await limit("signInPair", `${email}|${address}`)).allowed &&
          (await limit("signInEmail", email)).allowed;
        if (!allowed) throw new Error(TOO_MANY_TRIES);
        const signedInAt = Date.now(); // before the hash is read: a change made meanwhile ends this session
        const store = await getStore();
        const person = await store.getPersonByEmail(email);
        if (!person || isDeletedAccount(person)) return null;
        const hash = await store.getPasswordHash(person.id);
        if (!hash || !verifyPassword(password, hash)) return null;
        return { id: person.id, name: person.name, email: person.email, signedInAt };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.personId = user.id;
        token.signedInAt = (user as { signedInAt?: number }).signedInAt;
      }
      return token;
    },
    async session({ session, token }) {
      const out = session as unknown as { personId?: string; signedInAt?: number };
      out.personId = token.personId as string | undefined;
      out.signedInAt = token.signedInAt as number | undefined;
      return session;
    },
  },
};
