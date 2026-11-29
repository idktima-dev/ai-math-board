import { useEffect, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { consumeAuthDestination, getOAuthError, navigate } from "../auth/authNavigation";
import { authStrings } from "../auth/strings";
import AuthLoadingScreen from "../components/AuthLoadingScreen";
import "./Auth.css";

function AuthCallback() {
  const strings = authStrings();
  const { user, isLoading, error: sessionError } = useAuth();
  const [callbackError] = useState(getOAuthError);

  useEffect(() => {
    if (!isLoading && user && !callbackError) {
      navigate(consumeAuthDestination());
    }
  }, [callbackError, isLoading, user]);

  if (isLoading) return <AuthLoadingScreen />;
  if (user && !callbackError) return <AuthLoadingScreen />;

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="callback-title">
        <p className="auth-eyebrow">{strings.appName}</p>
        <h1 id="callback-title">{strings.oauthFailedHeading}</h1>
        <p className="auth-error" role="alert">
          {callbackError
            ? `${strings.oauthError}: ${callbackError}`
            : sessionError
              ? `${strings.sessionError} ${sessionError}`
              : strings.sessionAfterSignInFailed}
        </p>
        <a className="auth-link-button" href="/login">{strings.backToSignIn}</a>
      </section>
    </main>
  );
}

export default AuthCallback;
