import "../pages/Auth.css";
import { authStrings } from "../auth/strings";

function AuthLoadingScreen() {
  const strings = authStrings();
  return (
    <main className="auth-page">
      <section className="auth-card auth-loading" role="status" aria-live="polite">
        <span className="auth-spinner" aria-hidden="true" />
        <p>{strings.checkingSession}</p>
      </section>
    </main>
  );
}

export default AuthLoadingScreen;
