'use server';
import { AuthError } from 'next-auth';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { signIn, signOut } from '@/auth';

export type FormState = { error?: string };

export async function login(_: FormState, form: FormData): Promise<FormState> {
  try {
    await signIn('credentials', { email: form.get('email'), password: form.get('password'), redirectTo: String(form.get('next') || '/') });
    return {};
  } catch (e) {
    if (e instanceof AuthError) return { error: 'Email or password is incorrect.' };
    throw e; // redirect
  }
}

const reg = z.object({ name: z.string().trim().min(2).max(80), email: z.string().email(), password: z.string().min(10).max(200) });

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const parsed = reg.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: 'Enter your name, a valid email and a password of at least 10 characters.' };
  const email = parsed.data.email.toLowerCase();
  if (await prisma.user.findUnique({ where: { email } })) return { error: 'An account with that email already exists.' };
  // The very first account on a new site becomes the admin; everyone after that starts as a fan.
  const firstUser = (await prisma.user.count({ where: { role: 'ADMIN' } })) === 0;
  await prisma.user.create({ data: { email, name: parsed.data.name, passwordHash: await bcrypt.hash(parsed.data.password, 12), role: firstUser ? 'ADMIN' : 'FAN' } });
  try { await signIn('credentials', { email, password: parsed.data.password, redirectTo: '/account' }); } catch (e) { if (e instanceof AuthError) return { error: 'Account created. Please sign in.' }; throw e; }
  return {};
}

export async function logout() { await signOut({ redirectTo: '/' }); }
