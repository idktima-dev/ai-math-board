import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "../auth/useAuth";
import { isStudentRole, isTeacherRole } from "../auth/authorization";
import { navigate } from "../auth/authNavigation";
import { getSupabaseClient } from "../lib/supabase";
import AuthLoadingScreen from "./AuthLoadingScreen";
import "../pages/Auth.css";

export type ProfileRole = "teacher" | "student";

type RoleRouteProps = {
  allowedRole?: ProfileRole;
  children: ReactNode | ((role: ProfileRole) => ReactNode);
};

type RoleState =
  | { userId: string; status: "loaded"; role: ProfileRole }
  | { userId: string; status: "error"; message: string };

function RoleRoute({ allowedRole, children }: RoleRouteProps) {
  const { user, isLoading: isAuthLoading } = useAuth();
  const userId = user?.id ?? null;
  const [roleState, setRoleState] = useState<RoleState | null>(null);
  const currentState = roleState?.userId === userId ? roleState : null;

  useEffect(() => {
    if (
      currentState?.status === "loaded" &&
      allowedRole &&
      currentState.role !== allowedRole
    ) {
      navigate("/dashboard");
    }
  }, [allowedRole, currentState]);

  useEffect(() => {
    if (isAuthLoading || !userId) return;
    const activeUserId = userId;

    let active = true;
    async function loadRole() {
      try {
        const { data, error } = await getSupabaseClient()
          .from("profiles")
          .select("role")
          .eq("id", activeUserId)
          .single();
        if (!active) return;
        if (error) {
          setRoleState({
            userId: activeUserId,
            status: "error",
            message: error.message,
          });
          return;
        }
        if (isTeacherRole(data?.role) || isStudentRole(data?.role)) {
          setRoleState({
            userId: activeUserId,
            status: "loaded",
            role: data.role,
          });
          return;
        }
        navigate("/dashboard");
      } catch (error) {
        if (!active) return;
        setRoleState({
          userId: activeUserId,
          status: "error",
          message: error instanceof Error
            ? error.message
            : "Не удалось проверить роль пользователя.",
        });
      }
    }

    void loadRole();
    return () => {
      active = false;
    };
  }, [isAuthLoading, userId]);

  if (isAuthLoading || !userId || !currentState) {
    return <AuthLoadingScreen />;
  }
  if (currentState.status === "error") {
    return (
      <main className="auth-page">
        <section className="auth-card" aria-labelledby="role-access-title">
          <h1 id="role-access-title">Не удалось проверить доступ</h1>
          <p className="auth-error" role="alert">
            Не удалось проверить роль пользователя: {currentState.message}
          </p>
          <button
            className="auth-link-button"
            type="button"
            onClick={() => navigate("/dashboard")}
          >
            Назад
          </button>
        </section>
      </main>
    );
  }
  if (allowedRole && currentState.role !== allowedRole) {
    return <AuthLoadingScreen />;
  }
  return typeof children === "function"
    ? children(currentState.role)
    : children;
}

export default RoleRoute;
