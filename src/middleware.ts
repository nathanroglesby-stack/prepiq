import NextAuth from 'next-auth';
import { NextResponse } from 'next/server';
import { authConfig } from './auth.config';

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const role = (req.auth?.user as { role?: string } | undefined)?.role;
  const p = req.nextUrl.pathname;
  if (p.startsWith('/admin') && role !== 'ADMIN') return NextResponse.redirect(new URL('/login?next=' + p, req.url));
  if (p.startsWith('/submit') && !role) return NextResponse.redirect(new URL('/login?next=/submit', req.url));
});

export const config = { matcher: ['/admin/:path*', '/submit/:path*'] };
