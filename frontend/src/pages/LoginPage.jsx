import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { EMAIL_RE, fieldErrorsFrom, safeRedirect } from '../utils/forms';
import FormField from '../components/FormField';
import Alert from '../components/Alert';

export default function LoginPage() {
  useDocumentTitle('Log in');
  const { status, notice, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const target = safeRedirect(location.state?.from);

  if (status === 'authenticated' && !busy) return <Navigate to={target} replace />;

  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const next = {};
    if (!EMAIL_RE.test(values.email.trim())) next.email = 'Enter a valid email address';
    if (!values.password) next.password = 'Enter your password';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await login({ email: values.email.trim(), password: values.password });
      navigate(target, { replace: true });
    } catch (err) {
      setErrors(fieldErrorsFrom(err));
      setFormError(err.code === 'INVALID_CREDENTIALS' ? 'That email and password do not match an account.' : err.message);
      setBusy(false);
    }
  };

  return (
    <div className="container page page--narrow">
      <div className="auth-card">
        <h1>Welcome back</h1>
        <p className="page__lead">Log in to save favourites and report sightings.</p>
        {notice && <Alert variant="info">{notice}</Alert>}
        {formError && <Alert variant="error">{formError}</Alert>}
        <form onSubmit={onSubmit} noValidate className="form">
          <FormField label="Email" type="email" name="email" autoComplete="email" value={values.email} onChange={set('email')} error={errors.email} />
          <FormField label="Password" type="password" name="password" autoComplete="current-password" value={values.password} onChange={set('password')} error={errors.password} />
          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        </form>
        <p className="auth-card__alt">New to FaunTrail? <Link to="/register" state={location.state}>Create an account</Link></p>
      </div>
    </div>
  );
}
