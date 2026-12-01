'use client';
import { useActionState } from 'react';
import { submitScore, type SubmitState } from './actions';

export default function SubmitForm({ schools }: { schools: string[] }) {
  const [state, action, pending] = useActionState<SubmitState, FormData>(submitScore, {});
  return (
    <form action={action} className="form">
      <datalist id="schools">{schools.map((s) => <option key={s} value={s} />)}</datalist>
      <label>Game date<input name="date" type="date" required /></label>
      <label>Away team<input name="awayName" list="schools" required maxLength={80} /></label>
      <label>Away score<input name="awayScore" type="number" min={0} max={150} required /></label>
      <label>Home team<input name="homeName" list="schools" required maxLength={80} /></label>
      <label>Home score<input name="homeScore" type="number" min={0} max={150} required /></label>
      <label>Round (optional)<input name="round" placeholder="Regular season, District, 3A Regional Final…" maxLength={60} /></label>
      <label>Notes for reviewers (optional)<textarea name="notes" rows={3} maxLength={500} /></label>
      <button className="btn" disabled={pending}>{pending ? 'Submitting…' : 'Submit final score'}</button>
      {state.ok && <p role="status">Thanks. Your score is pending review.</p>}
      {state.error && <p className="err" role="alert">{state.error}</p>}
    </form>
  );
}
