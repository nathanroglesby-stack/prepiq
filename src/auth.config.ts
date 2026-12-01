/* Edge-safe Auth.js settings shared by middleware and the full config in auth.ts.
   No database access here: middleware runs on the Edge runtime. */
import type { NextAuthConfig } from 'next-auth';

export const authConfig = {
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  providers: [],
  callbacks: {
    async jwt({ token, user }) {
      if (user) { token.role = (user as any).role; token.schoolId = (user as any).schoolId; token.uid = (user as any).id; }
      return token;
    },
    async session({ session, token }) {
      (session.user as any).id = token.uid;
      (session.user as any).role = token.role ?? 'FAN';
      (session.user as any).schoolId = token.schoolId ?? null;
      return session;
    },
  },
} satisfies NextAuthConfig;
