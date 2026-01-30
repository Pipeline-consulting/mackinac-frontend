import { Outlet } from "react-router-dom";
import { Sidebar } from "@/components/Sidebar";
import { MobileBottomNav } from "@/components/MobileBottomNav";

export default function AINotesLayout() {
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex-1 overflow-auto pb-16 md:pb-0">
        <Outlet />
      </div>
      <MobileBottomNav />
    </div>
  );
}
