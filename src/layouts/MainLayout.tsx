import { Outlet } from "react-router-dom";
import { Sidebar } from "../components/Sidebar";
import { MobileBottomNav } from "../components/MobileBottomNav";
import { useAuth } from "../contexts/AuthContext";
import { Loader2 } from "lucide-react";

export function MainLayout() {
  const { loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex-1 min-h-0 overflow-auto pb-16 md:pb-0">
        <Outlet />
      </div>
      <MobileBottomNav />
    </div>
  );
}
