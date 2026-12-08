import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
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
      async authorize(credentials) {
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        if (!email || !password) return null;
        const store = await getStore();
        const person = await store.getPersonByEmail(email);
        if (!person) return null;
        const hash = await store.getPasswordHash(person.id);
        if (!hash || !verifyPassword(password, hash)) return null;
        return { id: person.id, name: person.name, email: person.email };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.personId = user.id;
      return token;
    },
    async session({ session, token }) {
      (session as unknown as { personId?: string }).personId = token.personId as string | undefined;
      return session;
    },
  },
};
