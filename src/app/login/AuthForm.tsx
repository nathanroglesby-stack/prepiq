'use client';
import { useActionState } from 'react';
import { login, register, type FormState } from './actions';

export default function AuthForm({ mode, next }: { mode: 'login' | 'register'; next?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(mode === 'login' ? login : register, {});
  return (
    <form action={action} className="form">
      {mode === 'register' && <label>Name<input name="name" required autoComplete="name" /></label>}
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" required minLength={mode === 'register' ? 10 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
      <input type="hidden" name="next" value={next ?? '/'} />
      <button className="btn" disabled={pending}>{pending ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
      {state.error && <p className="err" role="alert">{state.error}</p>}
    </form>
  );
}
