import { ReactNode } from "react";
import { useAuth } from "../contexts/AuthContext";
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { canAccessBillTracker } from "../lib/roles";

interface ProtectedRouteProps {
  children: ReactNode;
  requiredRole?: string;
  /** User must have at least one of these roles (lowercase DB values). */
  requiredAnyRole?: string[];
  /** @mackinac.org login, or an external account granted bill_tracker. Miss sends the user to /chat. */
  requireBillTracker?: boolean;
}

export function ProtectedRoute({ children, requiredRole, requiredAnyRole, requireBillTracker }: ProtectedRouteProps) {
  const { user, loading } = useAuth();

  // Show loading state while checking auth
  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // If user is not authenticated, they'll be redirected by AuthContext
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // If a specific role is required and user doesn't have it, redirect to chat
  if (requiredRole && !user.roles?.includes(requiredRole.toLowerCase())) {
    return <Navigate to="/chat" replace />;
  }

  if (
    requiredAnyRole &&
    requiredAnyRole.length > 0 &&
    !requiredAnyRole.some((role) => user.roles?.includes(role.toLowerCase()))
  ) {
    return <Navigate to="/chat" replace />;
  }

  if (requireBillTracker && !canAccessBillTracker(user)) {
    return <Navigate to="/chat" replace />;
  }

  return <>{children}</>;
}