import { useEffect, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { navigate, saveAuthDestination } from "../auth/authNavigation";
import { authStrings } from "../auth/strings";
import { getSupabaseClient } from "../lib/supabase";
import "./Auth.css";

function getRequestedDestination(): string {
  const requested = new URLSearchParams(window.location.search).get("next");
  return requested === "/mathboard" || requested === "/dashboard"
    ? requested
    : "/dashboard";
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" className="google-mark" viewBox="0 0 48 48">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.73 7.18l7.66 5.94c4.47-4.13 7.11-10.2 7.11-17.59Z" />
      <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z" />
      <path fill="#34A853" d="M24 48c6.47 0 11.91-2.13 15.87-5.86l-7.66-5.94c-2.13 1.43-4.85 2.27-8.21 2.27-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
    </svg>
  );
}

function LoginPage() {
  const strings = authStrings();
  const { user, isLoading, error: sessionError } = useAuth();
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && user) navigate("/dashboard");
  }, [isLoading, user]);

  async function handleGoogleSignIn() {
    setError(null);
    setIsSigningIn(true);
    try {
      saveAuthDestination(getRequestedDestination());
      const { error: authError } = await getSupabaseClient().auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (authError) {
        setError(authError.message);
        setIsSigningIn(false);
      }
    } catch (signInError) {
      setError(
        signInError instanceof Error
          ? signInError.message
          : strings.googleSignInFailed,
      );
      setIsSigningIn(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-title">
        <div className="auth-brand-mark" aria-hidden="true">∑</div>
        <p className="auth-eyebrow">{strings.appName}</p>
        <h1 id="login-title">{strings.signInHeading}</h1>
        <p className="auth-description">{strings.signInDescription}</p>
        {(error || sessionError) && (
          <p className="auth-error" role="alert">
            {error ?? `${strings.sessionError} ${sessionError}`}
          </p>
        )}
        <button
          className="google-sign-in"
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={isLoading || isSigningIn || Boolean(user)}
        >
          <GoogleMark />
          {isSigningIn ? strings.startingGoogleSignIn : strings.continueWithGoogle}
        </button>
        <p className="auth-footnote">{strings.googleSecurityNote}</p>
      </section>
    </main>
  );
}

export default LoginPage;
