import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";

export function RequireOwner() {
  const { role } = useAuth();
  return role === "owner" ? <Outlet /> : <Navigate to="/residents" replace />;
}
