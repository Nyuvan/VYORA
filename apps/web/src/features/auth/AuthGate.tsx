import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { VyoraApiClient } from '../../data/apiClient';
import {
  SupabaseAuthClient,
  SupabaseAuthError,
  getSupabaseAuthConfig,
  isProductionBuild,
  type AuthSession
} from '../../data/authClient';
import { L, useLanguage, type Language } from '../../i18n';

interface AuthGateProps {
  children: (client: VyoraApiClient, onUnauthorized: () => void) => React.ReactNode;
}

type AuthMode = 'signin' | 'signup' | 'forgot';

function authErrorText(err: unknown, language: Language): string {
  const code = err instanceof SupabaseAuthError ? err.code : '';
  switch (code) {
    case 'INVALID_CREDENTIALS':
      return L(language, 'Incorrect email or password.', 'ईमेल या पासवर्ड गलत है।');
    case 'EMAIL_NOT_CONFIRMED':
      return L(
        language,
        'Your email address is not confirmed yet. Confirm it from the email we sent, or resend the confirmation email below.',
        'आपका ईमेल पता अभी पुष्ट नहीं हुआ है। हमारे भेजे ईमेल में पुष्टि करें, या नीचे पुष्टि ईमेल फिर भेजें।',
      );
    case 'ACCOUNT_EXISTS':
      return L(
        language,
        'An account with this email already exists. Sign in instead, or reset the password if you forgot it.',
        'इस ईमेल से खाता पहले से है। इसके बजाय साइन इन करें, या पासवर्ड भूल गए हों तो रीसेट करें।',
      );
    case 'WEAK_PASSWORD':
      return L(language, 'Choose a stronger password (at least 6 characters).', 'मज़बूत पासवर्ड चुनें (कम से कम 6 अक्षर)।');
    case 'INVALID_EMAIL':
      return L(language, 'Enter a valid email address.', 'सही ईमेल पता लिखें।');
    case 'RATE_LIMITED':
      return L(language, 'Too many attempts. Wait a moment and try again.', 'बहुत ज़्यादा कोशिशें हो गईं। थोड़ी देर बाद फिर कोशिश करें।');
    case 'SIGNUP_DISABLED':
      return L(language, 'New account registration is disabled for this service.', 'इस सेवा में नया खाता बनाना बंद है।');
    case 'EXPIRED_LINK':
      return L(language, 'This email link is invalid or has expired. Request a new one.', 'यह ईमेल लिंक गलत या समय-समाप्त है। नया लिंक मंगाएँ।');
    case 'SAME_PASSWORD':
      return L(language, 'Choose a password different from your previous password.', 'पुराने पासवर्ड से अलग नया पासवर्ड चुनें।');
    case 'AUTH_NETWORK_ERROR':
      return L(language, 'Could not reach Supabase Auth. Check your network connection and try again.', 'Supabase Auth से संपर्क नहीं हो पाया। इंटरनेट कनेक्शन जाँचें और फिर कोशिश करें।');
    case 'AUTH_UNAVAILABLE':
      return L(language, 'Sign-in service is temporarily unavailable. Try again shortly.', 'साइन-इन सेवा अस्थायी रूप से उपलब्ध नहीं है। थोड़ी देर बाद कोशिश करें।');
    case 'SESSION_EXPIRED':
      return L(language, 'Your session expired. Sign in again.', 'आपका सत्र समाप्त हो गया। फिर से साइन इन करें।');
    default:
      if (err instanceof SupabaseAuthError) {
        if (language === 'hi') {
          return L(language, err.message, 'प्रमाणीकरण विफल रहा। फिर कोशिश करें।');
        }
        return err.message;
      }
      if (err instanceof Error) return err.message;
      return L(language, 'Authentication failed. Try again.', 'प्रमाणीकरण विफल रहा। फिर कोशिश करें।');
  }
}

function safeRedirectTo(): string {
  if (typeof window === 'undefined') return undefined as unknown as string;
  return `${window.location.origin}/demo`;
}

export const AuthGate: React.FC<AuthGateProps> = ({ children }) => {
  const { language, setLanguage } = useLanguage();
  const config = useMemo(() => getSupabaseAuthConfig(), []);
  const auth = useMemo(() => (config.configured ? new SupabaseAuthClient(config) : null), [config]);
  const production = isProductionBuild();
  const client = useMemo(
    () => new VyoraApiClient(undefined, 2, auth ? () => auth.getAccessToken() : undefined),
    [auth]
  );
  const [checking, setChecking] = useState(Boolean(auth));
  const [session, setSession] = useState<AuthSession | null>(null);
  const [recovery, setRecovery] = useState(false);
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState('');

  useEffect(() => {
    if (!auth) return;
    let active = true;
    const unsubscribe = auth.subscribe((next) => {
      if (!active) return;
      setSession(next);
      setRecovery(Boolean(next && auth.isRecoveryMode()));
    });
    void (async () => {
      try {
        const restored = await auth.restoreSession();
        if (active) {
          setSession(restored);
          setRecovery(Boolean(restored && auth.isRecoveryMode()));
        }
      } catch (err) {
        if (active) {
          setSession(null);
          setError(authErrorText(err, language));
        }
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth]);

  const resetMessages = () => {
    setError(null);
    setNotice(null);
  };

  const switchMode = (next: AuthMode) => {
    resetMessages();
    setMode(next);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSignIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!auth) return;
    if (!email.trim() || !password) {
      setError(L(language, 'Enter your email address and password.', 'अपना ईमेल पता और पासवर्ड लिखें।'));
      return;
    }
    setBusy(true);
    resetMessages();
    try {
      await auth.signIn(email, password);
      setPassword('');
      setPendingConfirmationEmail('');
    } catch (err) {
      if (err instanceof SupabaseAuthError && err.code === 'EMAIL_NOT_CONFIRMED') {
        setPendingConfirmationEmail(email.trim());
      }
      setError(authErrorText(err, language));
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!auth) return;
    if (!email.trim()) {
      setError(L(language, 'Enter your email address.', 'अपना ईमेल पता लिखें।'));
      return;
    }
    if (password.length < 6) {
      setError(L(language, 'Choose a password with at least 6 characters.', 'कम से कम 6 अक्षरों का पासवर्ड चुनें।'));
      return;
    }
    if (password !== confirmPassword) {
      setError(L(language, 'The two passwords do not match.', 'दोनों पासवर्ड मेल नहीं खाते।'));
      return;
    }
    setBusy(true);
    resetMessages();
    try {
      const result = await auth.signUp(email, password, safeRedirectTo());
      setPassword('');
      setConfirmPassword('');
      if (result.needsEmailConfirmation) {
        setPendingConfirmationEmail(email.trim());
        setMode('signin');
        setNotice(
          L(
            language,
            'Account created. Check your email and confirm your address, then sign in.',
            'खाता बन गया। अपना ईमेल देखें और पता पुष्ट करें, फिर साइन इन करें।',
          ),
        );
      } else {
        setPendingConfirmationEmail('');
      }
    } catch (err) {
      setError(authErrorText(err, language));
    } finally {
      setBusy(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!auth || !pendingConfirmationEmail) return;
    setBusy(true);
    resetMessages();
    try {
      await auth.resendConfirmation(pendingConfirmationEmail, safeRedirectTo());
      setNotice(
        L(
          language,
          `Confirmation email sent again to ${pendingConfirmationEmail}. Check your inbox and spam folder.`,
          `पुष्टि ईमेल ${pendingConfirmationEmail} पर दोबारा भेजा गया। इनबॉक्स और स्पैम फ़ोल्डर देखें।`,
        ),
      );
    } catch (err) {
      setError(authErrorText(err, language));
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!auth) return;
    if (!email.trim()) {
      setError(L(language, 'Enter the email address for your account.', 'अपने खाते का ईमेल पता लिखें।'));
      return;
    }
    setBusy(true);
    resetMessages();
    try {
      await auth.requestPasswordReset(email, safeRedirectTo());
      setNotice(
        L(
          language,
          'If an account exists for that email, a password reset link has been sent. Open the link on this device to set a new password.',
          'अगर इस ईमेल से कोई खाता है, तो पासवर्ड रीसेट लिंक भेजा गया है। नया पासवर्ड बनाने के लिए लिंक इसी डिवाइस पर खोलें।',
        ),
      );
      setMode('signin');
    } catch (err) {
      setError(authErrorText(err, language));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!auth) return;
    if (password.length < 6) {
      setError(L(language, 'Choose a password with at least 6 characters.', 'कम से कम 6 अक्षरों का पासवर्ड चुनें।'));
      return;
    }
    if (password !== confirmPassword) {
      setError(L(language, 'The two passwords do not match.', 'दोनों पासवर्ड मेल नहीं खाते।'));
      return;
    }
    setBusy(true);
    resetMessages();
    try {
      await auth.updatePassword(password);
      setRecovery(false);
      setPassword('');
      setConfirmPassword('');
      setNotice(L(language, 'Password updated. You are signed in.', 'पासवर्ड बदल गया। आप साइन इन हैं।'));
    } catch (err) {
      setError(authErrorText(err, language));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (!auth) return;
    setBusy(true);
    resetMessages();
    try {
      await auth.signOut();
      setMode('signin');
      setRecovery(false);
      setNotice(L(language, 'Signed out.', 'साइन आउट हो गया।'));
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  const handleUnauthorized = useCallback(() => {
    if (!auth) return;
    auth.clearSession();
    setRecovery(false);
    setMode('signin');
    setNotice(L(language, 'Your session expired. Please sign in again.', 'आपका सत्र समाप्त हो गया। कृपया फिर से साइन इन करें।'));
    setPassword('');
  }, [auth, language]);

  const languageSwitch = (
    <label className="vyora-language-switch">
      <span>{L(language, 'Language', 'भाषा')}</span>
      <select
        className="vyora-input"
        aria-label={L(language, 'Language', 'भाषा')}
        value={language}
        onChange={(e) => setLanguage(e.target.value as Language)}
      >
        <option value="en">English</option>
        <option value="hi">हिंदी</option>
      </select>
    </label>
  );

  if (!config.configured) {
    if (production) {
      return (
        <section className="vyora-card vyora-auth-card" role="alert">
          <h2 className="vyora-heading-sm">{L(language, 'Authentication is not configured', 'प्रमाणीकरण कॉन्फ़िगर नहीं है')}</h2>
          <p className="vyora-muted-text">
            {L(
              language,
              'This production build is missing Supabase authentication configuration. Rebuild the frontend with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set, and serve it alongside the VYORA API configured for Supabase Auth.',
              'इस प्रोडक्शन बिल्ड में Supabase प्रमाणीकरण कॉन्फ़िगरेशन नहीं है। VITE_SUPABASE_URL और VITE_SUPABASE_ANON_KEY सेट करके फ्रंटएंड दोबारा बनाएँ और VYORA API को Supabase Auth के साथ चलाएँ।',
            )}
          </p>
        </section>
      );
    }
    return (
      <div className="vyora-auth-wrap">
        <p className="vyora-alert vyora-alert-neutral" role="status">
          {L(
            language,
            'Local development auth is active (server VYORA_AUTH_MODE=dev). Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to use Supabase sign-in.',
            'लोकल डेवलपमेंट ऑथ सक्रिय है (सर्वर VYORA_AUTH_MODE=dev)। Supabase साइन-इन के लिए VITE_SUPABASE_URL और VITE_SUPABASE_ANON_KEY सेट करें।',
          )}
        </p>
        {children(client, () => {})}
      </div>
    );
  }

  if (checking) {
    return (
      <section className="vyora-card vyora-auth-card" role="status">
        <p className="vyora-muted-text">{L(language, 'Checking your session…', 'आपका सत्र जाँचा जा रहा है…')}</p>
      </section>
    );
  }

  if (!session) {
    return (
      <section className="vyora-card vyora-auth-card" aria-labelledby="vyora-signin-heading">
        <div className="vyora-auth-topline">
          <h2 id="vyora-signin-heading" className="vyora-heading-sm">
            {mode === 'signup'
              ? L(language, 'Create your VYORA account', 'अपना VYORA खाता बनाएँ')
              : mode === 'forgot'
                ? L(language, 'Reset your password', 'अपना पासवर्ड रीसेट करें')
                : L(language, 'Sign in to VYORA', 'VYORA में साइन इन करें')}
          </h2>
          {languageSwitch}
        </div>
        <p className="vyora-muted-text">
          {mode === 'signup'
            ? L(
                language,
                'Create an account with your email address. Your farms, observations, Blood assessments and photographs stay private to your account.',
                'अपने ईमेल पते से खाता बनाएँ। आपके खेत, अवलोकन, Blood मूल्यांकन और फ़ोटो केवल आपके खाते तक निजी रहते हैं।',
              )
            : mode === 'forgot'
              ? L(
                  language,
                  'Enter your account email and we will send a link to set a new password.',
                  'अपने खाते का ईमेल लिखें, हम नया पासवर्ड बनाने का लिंक भेजेंगे।',
                )
              : L(
                  language,
                  'Farms, field observations, Blood assessments and photographs are private to your account. Sign-in is handled by Supabase Auth.',
                  'खेत, खेत के अवलोकन, Blood मूल्यांकन और फ़ोटो आपके खाते तक निजी हैं। साइन-इन Supabase Auth द्वारा होता है।',
                )}
        </p>

        {error && (
          <p className="vyora-alert vyora-alert-warn" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="vyora-alert vyora-alert-neutral" role="status">
            {notice}
          </p>
        )}

        {pendingConfirmationEmail && mode === 'signin' && (
          <div className="vyora-button-row">
            <button
              type="button"
              className="vyora-btn vyora-btn-secondary"
              onClick={() => void handleResendConfirmation()}
              disabled={busy}
            >
              {L(language, 'Resend confirmation email', 'पुष्टि ईमेल फिर भेजें')}
            </button>
          </div>
        )}

        {mode === 'signin' && (
          <form className="vyora-auth-form" onSubmit={handleSignIn} noValidate>
            <div className="vyora-field-group">
              <label htmlFor="vyora-auth-email" className="vyora-label">
                {L(language, 'Email address', 'ईमेल पता')}
              </label>
              <input
                id="vyora-auth-email"
                type="email"
                className="vyora-input"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="vyora-field-group">
              <label htmlFor="vyora-auth-password" className="vyora-label">
                {L(language, 'Password', 'पासवर्ड')}
              </label>
              <input
                id="vyora-auth-password"
                type="password"
                className="vyora-input"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="vyora-button-row">
              <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busy}>
                {busy ? L(language, 'Signing in…', 'साइन इन हो रहा है…') : L(language, 'Sign in', 'साइन इन करें')}
              </button>
            </div>
            <div className="vyora-auth-links">
              <button type="button" className="vyora-text-link" onClick={() => switchMode('signup')}>
                {L(language, 'Create a new account', 'नया खाता बनाएँ')}
              </button>
              <button type="button" className="vyora-text-link" onClick={() => switchMode('forgot')}>
                {L(language, 'Forgot password?', 'पासवर्ड भूल गए?')}
              </button>
            </div>
          </form>
        )}

        {mode === 'signup' && (
          <form className="vyora-auth-form" onSubmit={handleSignUp} noValidate>
            <div className="vyora-field-group">
              <label htmlFor="vyora-signup-email" className="vyora-label">
                {L(language, 'Email address', 'ईमेल पता')}
              </label>
              <input
                id="vyora-signup-email"
                type="email"
                className="vyora-input"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="vyora-field-group">
              <label htmlFor="vyora-signup-password" className="vyora-label">
                {L(language, 'Password (at least 6 characters)', 'पासवर्ड (कम से कम 6 अक्षर)')}
              </label>
              <input
                id="vyora-signup-password"
                type="password"
                className="vyora-input"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="vyora-field-group">
              <label htmlFor="vyora-signup-confirm" className="vyora-label">
                {L(language, 'Confirm password', 'पासवर्ड दोबारा लिखें')}
              </label>
              <input
                id="vyora-signup-confirm"
                type="password"
                className="vyora-input"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            <div className="vyora-button-row">
              <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busy}>
                {busy ? L(language, 'Creating account…', 'खाता बन रहा है…') : L(language, 'Create account', 'खाता बनाएँ')}
              </button>
              <button type="button" className="vyora-btn vyora-btn-secondary" onClick={() => switchMode('signin')}>
                {L(language, 'Back to sign in', 'साइन इन पर वापस जाएँ')}
              </button>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <form className="vyora-auth-form" onSubmit={handleForgot} noValidate>
            <div className="vyora-field-group">
              <label htmlFor="vyora-forgot-email" className="vyora-label">
                {L(language, 'Email address', 'ईमेल पता')}
              </label>
              <input
                id="vyora-forgot-email"
                type="email"
                className="vyora-input"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="vyora-button-row">
              <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busy}>
                {busy ? L(language, 'Sending…', 'भेजा जा रहा है…') : L(language, 'Send reset link', 'रीसेट लिंक भेजें')}
              </button>
              <button type="button" className="vyora-btn vyora-btn-secondary" onClick={() => switchMode('signin')}>
                {L(language, 'Back to sign in', 'साइन इन पर वापस जाएँ')}
              </button>
            </div>
          </form>
        )}
      </section>
    );
  }

  if (recovery) {
    return (
      <section className="vyora-card vyora-auth-card" aria-labelledby="vyora-reset-heading">
        <div className="vyora-auth-topline">
          <h2 id="vyora-reset-heading" className="vyora-heading-sm">
            {L(language, 'Choose a new password', 'नया पासवर्ड चुनें')}
          </h2>
          {languageSwitch}
        </div>
        <p className="vyora-muted-text">
          {L(
            language,
            `Setting a new password for ${session.user.email || session.user.id}.`,
            `${session.user.email || session.user.id} के लिए नया पासवर्ड सेट कर रहे हैं।`,
          )}
        </p>
        {error && (
          <p className="vyora-alert vyora-alert-warn" role="alert">
            {error}
          </p>
        )}
        <form className="vyora-auth-form" onSubmit={handleResetPassword} noValidate>
          <div className="vyora-field-group">
            <label htmlFor="vyora-reset-password" className="vyora-label">
              {L(language, 'New password (at least 6 characters)', 'नया पासवर्ड (कम से कम 6 अक्षर)')}
            </label>
            <input
              id="vyora-reset-password"
              type="password"
              className="vyora-input"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="vyora-field-group">
            <label htmlFor="vyora-reset-confirm" className="vyora-label">
              {L(language, 'Confirm new password', 'नया पासवर्ड दोबारा लिखें')}
            </label>
            <input
              id="vyora-reset-confirm"
              type="password"
              className="vyora-input"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>
          <div className="vyora-button-row">
            <button type="submit" className="vyora-btn vyora-btn-primary" disabled={busy}>
              {busy ? L(language, 'Updating…', 'अपडेट हो रहा है…') : L(language, 'Update password', 'पासवर्ड अपडेट करें')}
            </button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <div className="vyora-auth-wrap">
      <div className="vyora-auth-bar">
        <p className="vyora-auth-identity">
          {L(language, 'Signed in as', 'साइन इन:')} <strong>{session.user.email || session.user.id}</strong>
        </p>
        <button
          type="button"
          className="vyora-btn vyora-btn-ghost"
          onClick={() => void handleSignOut()}
          disabled={busy}
        >
          {busy ? L(language, 'Signing out…', 'साइन आउट हो रहा है…') : L(language, 'Sign out', 'साइन आउट')}
        </button>
      </div>
      {error && (
        <p className="vyora-alert vyora-alert-warn" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="vyora-alert vyora-alert-neutral" role="status">
          {notice}
        </p>
      )}
      <React.Fragment key={session.user.id}>{children(client, handleUnauthorized)}</React.Fragment>
    </div>
  );
};
