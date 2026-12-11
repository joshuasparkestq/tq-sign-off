import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";

declare module "next-auth" {
  interface Session {
    /** GitHub login of the signed-in person. The access token is never put here. */
    login?: string;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    GitHub({
      // public_repo: review and merge on public repos as the signed-in person.
      authorization: { params: { scope: "read:user public_repo" } },
    }),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/" },
  callbacks: {
    jwt({ token, account, profile }) {
      if (account?.access_token) token.accessToken = account.access_token;
      if (profile && typeof profile.login === "string") token.login = profile.login;
      return token;
    },
    session({ session, token }) {
      // Only the login goes to the session. The token stays in the encrypted cookie.
      if (typeof token.login === "string") session.login = token.login;
      return session;
    },
  },
});
