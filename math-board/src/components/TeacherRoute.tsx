import type { ReactNode } from "react";
import RoleRoute from "./RoleRoute";

type TeacherRouteProps = {
  children: ReactNode;
};

function TeacherRoute({ children }: TeacherRouteProps) {
  return <RoleRoute allowedRole="teacher">{children}</RoleRoute>;
}

export default TeacherRoute;
