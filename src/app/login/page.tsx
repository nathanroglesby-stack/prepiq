import Link from 'next/link';
import AuthForm from './AuthForm';
export const metadata = { title: 'Sign in' };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (<section className="band"><div className="wrap" style={{ maxWidth: 560 }}>
    <h1>Sign in</h1><AuthForm mode="login" next={next?.startsWith('/') ? next : '/'} />
    <p className="sub">New here? <Link href="/register">Create an account</Link>. Coaches: create an account, then ask a PrepIQ admin to verify you as your school&apos;s coach.</p>
  </div></section>);
}
