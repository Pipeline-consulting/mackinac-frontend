import { Outlet } from "react-router-dom";
import { MobileBottomNav } from "@/components/ai-notes/MobileBottomNav";

export default function AINotesLayout() {
  return (
    <div className="min-h-screen bg-background">
      {/* Main content area with padding for bottom nav on mobile */}
      <main className="pb-20 md:pb-0">
        <Outlet />
      </main>
      
      {/* Mobile bottom navigation */}
      <MobileBottomNav />
    </div>
  );
}
