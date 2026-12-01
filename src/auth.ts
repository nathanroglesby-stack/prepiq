import NextAuth, { type DefaultSession } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { authConfig } from './auth.config';

type Role = 'FAN' | 'COACH' | 'ADMIN';
declare module 'next-auth' {
  interface Session { user: { id: string; role: Role; schoolId: string | null } & DefaultSession['user'] }
}

const creds = z.object({ email: z.string().email(), password: z.string().min(1) });

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = creds.safeParse(raw);
        if (!parsed.success) return null;
        const user = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
        if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) return null;
        return { id: user.id, email: user.email, name: user.name, role: user.role, schoolId: user.schoolId } as any;
      },
    }),
  ],
});

export async function requireRole(...roles: Role[]) {
  const s = await auth();
  if (!s?.user || !roles.includes(s.user.role)) throw new Error('Not authorized');
  return s.user;
}
