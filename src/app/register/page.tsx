import AuthForm from '../login/AuthForm';
export const metadata = { title: 'Create an account' };
export default function Register() {
  return (<section className="band"><div className="wrap" style={{ maxWidth: 560 }}>
    <h1>Create an account</h1><p className="sub">Accounts can report scores. Coach verification is done by a PrepIQ admin.</p><AuthForm mode="register" />
  </div></section>);
}
