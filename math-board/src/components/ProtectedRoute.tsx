import { useEffect, type ReactNode } from "react";
import { useAuth } from "../auth/useAuth";
import { navigate } from "../auth/authNavigation";
import AuthLoadingScreen from "./AuthLoadingScreen";

type ProtectedRouteProps = {
  children: ReactNode;
};

function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) {
      const destination = `${window.location.pathname}${window.location.search}`;
      navigate(`/login?next=${encodeURIComponent(destination)}`);
    }
  }, [isLoading, user]);

  if (isLoading || !user) return <AuthLoadingScreen />;
  return children;
}

export default ProtectedRoute;
