import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseClient } from "../lib/supabase";
import { navigate } from "../auth/authNavigation";
import { isTeacherRole } from "../auth/authorization";
import { getDashboardTaskAction } from "../auth/dashboardNavigation";
import { authStrings } from "../auth/strings";
import "./Auth.css";

type Profile = {
  id: string;
  email: string | null;
  created_at: string;
  role: string;
};

type ProfileState =
  | { status: "loading" }
  | { status: "loaded"; profile: Profile }
  | { status: "missing" }
  | { status: "error"; message: string };

const strings = authStrings();

function isProfile(value: unknown): value is Profile {
  if (typeof value !== "object" || value === null) return false;
  const profile = value as Record<string, unknown>;
  return (
    typeof profile.id === "string" &&
    (typeof profile.email === "string" || profile.email === null) &&
    typeof profile.created_at === "string" &&
    typeof profile.role === "string"
  );
}

function getGoogleDisplayName(user: User): string | null {
  const value = user.user_metadata?.full_name ?? user.user_metadata?.name;
  return typeof value === "string" && value.trim() ? value : null;
}

function getGoogleAvatar(user: User): string | null {
  const value = user.user_metadata?.avatar_url ?? user.user_metadata?.picture;
  return typeof value === "string" && value.trim() ? value : null;
}

function DashboardPage({ user }: { user: User }) {
  const [profileState, setProfileState] = useState<ProfileState>({
    status: "loading",
  });
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const displayName = getGoogleDisplayName(user);
  const avatar = getGoogleAvatar(user);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      const { data, error } = await getSupabaseClient()
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();
      if (!active) return;
      if (error) {
        if (error.code === "PGRST116") {
          setProfileState({ status: "missing" });
        } else {
          setProfileState({ status: "error", message: error.message });
        }
        return;
      }
      if (!isProfile(data)) {
        setProfileState({
          status: "error",
          message: strings.malformedProfile,
        });
        return;
      }
      setProfileState({ status: "loaded", profile: data });
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [user.id]);

  async function handleSignOut() {
    setSignOutError(null);
    setIsSigningOut(true);
    try {
      const { error } = await getSupabaseClient().auth.signOut();
      if (error) {
        setSignOutError(error.message);
        setIsSigningOut(false);
        return;
      }
      navigate("/login");
    } catch (error) {
      setSignOutError(
        error instanceof Error ? error.message : strings.signOutFailed,
      );
      setIsSigningOut(false);
    }
  }

  const role =
    profileState.status === "loaded"
      ? profileState.profile.role === "student"
        ? strings.student
        : profileState.profile.role === "teacher"
          ? strings.teacher
          : strings.unknownRole
      : null;
  const taskAction = getDashboardTaskAction(
    profileState.status === "loaded" ? profileState.profile.role : "student",
  );

  return (
    <main className="auth-page dashboard-page">
      <section className="dashboard-card" aria-labelledby="dashboard-title">
        <header className="dashboard-header">
          <div className="auth-brand">
            <span className="auth-brand-mark" aria-hidden="true">∑</span>
            <span>{strings.appName}</span>
          </div>
          <button
            className="sign-out-button"
            type="button"
            onClick={() => void handleSignOut()}
            disabled={isSigningOut}
          >
            {isSigningOut ? strings.signingOut : strings.signOut}
          </button>
        </header>

        <div className="dashboard-welcome">
          {avatar ? (
            <img className="user-avatar" src={avatar} alt="" referrerPolicy="no-referrer" />
          ) : (
            <div className="user-avatar avatar-placeholder" aria-hidden="true">
              {displayName?.slice(0, 1).toLocaleUpperCase() ?? "?"}
            </div>
          )}
          <p className="auth-eyebrow">{strings.account}</p>
          <h1 id="dashboard-title">
            {displayName ? strings.welcomeNamed(displayName) : strings.welcome}
          </h1>
          <p className="dashboard-email">{user.email ?? strings.emailMissing}</p>
        </div>

        <dl className="profile-details">
          <div>
            <dt>{strings.name}</dt>
            <dd>{displayName ?? strings.nameMissing}</dd>
          </div>
          <div>
            <dt>{strings.email}</dt>
            <dd>{user.email ?? strings.emailNotProvided}</dd>
          </div>
          <div>
            <dt>{strings.role}</dt>
            <dd>
              {profileState.status === "loading"
                ? strings.roleLoading
                : role ?? strings.roleUnavailable}
            </dd>
          </div>
        </dl>

        {profileState.status === "missing" && (
          <p className="profile-notice" role="status">
            {strings.profileMissing}
          </p>
        )}
        {profileState.status === "error" && (
          <p className="auth-error" role="alert">
            {strings.profileLoadFailed}: {profileState.message}
          </p>
        )}
        {signOutError && <p className="auth-error" role="alert">{signOutError}</p>}

        {profileState.status === "loading" ? (
          <button
            className="dashboard-primary-button"
            type="button"
            disabled
            aria-busy="true"
          >
            Загружается…
          </button>
        ) : profileState.status === "loaded" &&
          isTeacherRole(profileState.profile.role) ? (
          <>
            <button
              className="dashboard-primary-button"
              type="button"
              onClick={() => navigate(taskAction.path)}
            >
              {taskAction.label}
            </button>
            <button
              className="dashboard-secondary-button"
              type="button"
              onClick={() => navigate("/students")}
            >
              Ученики
            </button>
          </>
        ) : (
          <button
            className="dashboard-primary-button"
            type="button"
            onClick={() => navigate(taskAction.path)}
          >
            {taskAction.label}
          </button>
        )}
      </section>
    </main>
  );
}

export default DashboardPage;
