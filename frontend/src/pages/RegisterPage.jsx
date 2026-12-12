import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { EMAIL_RE, fieldErrorsFrom, passwordProblem, safeRedirect } from '../utils/forms';
import FormField from '../components/FormField';
import Alert from '../components/Alert';

export default function RegisterPage() {
  useDocumentTitle('Create an account');
  const { status, register } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '' });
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
    const name = values.name.trim();
    if (!name) next.name = 'Name is required';
    else if (name.length > 100) next.name = 'Name must be at most 100 characters';
    if (!EMAIL_RE.test(values.email.trim())) next.email = 'Enter a valid email address';
    const pw = passwordProblem(values.password);
    if (pw) next.password = pw;
    if (!next.password && values.confirm !== values.password) next.confirm = 'The passwords do not match';
    setErrors(next);
    setFormError('');
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await register({ name, email: values.email.trim(), password: values.password });
      navigate(target, { replace: true });
    } catch (err) {
      const fields = fieldErrorsFrom(err);
      if (err.code === 'EMAIL_TAKEN') fields.email = 'An account with this email already exists. Try logging in instead.';
      setErrors(fields);
      setFormError(Object.keys(fields).length ? 'Please fix the highlighted fields.' : err.message);
      setBusy(false);
    }
  };

  return (
    <div className="container page page--narrow">
      <div className="auth-card">
        <h1>Create your account</h1>
        <p className="page__lead">Save the animals you love and report your own sightings.</p>
        {formError && <Alert variant="error">{formError}</Alert>}
        <form onSubmit={onSubmit} noValidate className="form">
          <FormField label="Name" name="name" autoComplete="name" value={values.name} onChange={set('name')} error={errors.name} maxLength={100} />
          <FormField label="Email" type="email" name="email" autoComplete="email" value={values.email} onChange={set('email')} error={errors.email} />
          <FormField label="Password" type="password" name="password" autoComplete="new-password" value={values.password} onChange={set('password')} error={errors.password} hint="At least 8 characters, with a letter and a number." />
          <FormField label="Confirm password" type="password" name="confirm" autoComplete="new-password" value={values.confirm} onChange={set('confirm')} error={errors.confirm} />
          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
        </form>
        <p className="auth-card__alt">Already have an account? <Link to="/login" state={location.state}>Log in</Link></p>
      </div>
    </div>
  );
}
