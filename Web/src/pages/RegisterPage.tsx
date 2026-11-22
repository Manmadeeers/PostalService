import { useState, type FormEvent } from 'react';
import { Button } from '../components/Button';
import { FormFooter, FormHeader } from '../components/AuthShell';
import { Feedback } from '../components/Feedback';
import { FormField } from '../components/FormField';
import { PasswordChecklist } from '../components/PasswordChecklist';
import { apiRequest, getErrorMessage, type User } from '../lib/api';
import { AppLink, navigate } from '../lib/navigation';

interface RegistrationResult {
  user: User;
  message: string;
}

export function RegisterPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 12) {
      setError('Choose a password with at least 12 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest<RegistrationResult>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      navigate(`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="form-card form-card-wide">
      <FormHeader
        eyebrow="Start your route"
        title="Create your account"
        description="A few details are all we need. We’ll confirm your email before your first sign-in."
      />
      <form className="auth-form" onSubmit={submit} noValidate>
        {error && <Feedback tone="error">{error}</Feedback>}
        <FormField
          label="Email address"
          icon="mail"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <FormField
          label="Password"
          icon="lock"
          type="password"
          autoComplete="new-password"
          placeholder="Create a secure password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <PasswordChecklist password={password} />
        <FormField
          label="Confirm password"
          icon="lock"
          type="password"
          autoComplete="new-password"
          placeholder="Repeat your password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          error={confirmPassword && password !== confirmPassword ? 'Passwords do not match.' : undefined}
          required
        />
        <p className="terms-copy">
          By creating an account, you agree to use Postal Service responsibly and keep your access details private.
        </p>
        <Button type="submit" fullWidth loading={submitting}>
          Create account
        </Button>
      </form>
      <FormFooter>
        Already have an account? <AppLink to="/login">Sign in</AppLink>
      </FormFooter>
    </div>
  );
}
