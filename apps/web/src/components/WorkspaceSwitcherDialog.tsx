import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useWorkspace, Workspace } from "@/contexts/WorkspaceContext";
import { BookOpen, Users, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface WorkspaceSwitcherDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface WorkspaceCardProps {
  workspace: Workspace;
  title: string;
  description: string;
  icon: React.ReactNode;
  isActive: boolean;
  onClick: () => void;
}

function WorkspaceCard({ title, description, icon, isActive, onClick }: WorkspaceCardProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "relative flex flex-col items-center p-6 rounded-xl border-2 transition-all duration-200 text-center",
        "hover:border-shakespeare-500 hover:bg-mine-shaft-700/50",
        isActive 
          ? "border-shakespeare-500 bg-mine-shaft-700/50" 
          : "border-mine-shaft-600 bg-mine-shaft-800"
      )}
    >
      {isActive && (
        <div className="absolute top-3 right-3 h-5 w-5 rounded-full bg-shakespeare-500 flex items-center justify-center">
          <Check className="h-3 w-3 text-white" />
        </div>
      )}
      <div className={cn(
        "h-14 w-14 rounded-full flex items-center justify-center mb-4",
        isActive ? "bg-shakespeare-500/20" : "bg-mine-shaft-700"
      )}>
        {icon}
      </div>
      <h3 className="text-lg font-semibold text-sidebar-foreground mb-2">{title}</h3>
      <p className="text-sm text-sidebar-foreground/60 leading-relaxed">{description}</p>
    </button>
  );
}

export function WorkspaceSwitcherDialog({ open, onOpenChange }: WorkspaceSwitcherDialogProps) {
  const { workspace, setWorkspace } = useWorkspace();

  const handleSelect = (selected: Workspace) => {
    setWorkspace(selected);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] bg-mine-shaft-900 border-mine-shaft-700 p-6">
        <div className="text-center mb-6">
          <h2 className="text-xl font-semibold text-sidebar-foreground">Choose Workspace</h2>
          <p className="text-sm text-sidebar-foreground/60 mt-1">Select the tools you need</p>
        </div>
        
        <div className="grid grid-cols-2 gap-4">
          <WorkspaceCard
            workspace="research"
            title="Research"
            description="Policy research, document library, and AI-powered analysis"
            icon={<BookOpen className="h-7 w-7 text-shakespeare-400" />}
            isActive={workspace === 'research'}
            onClick={() => handleSelect('research')}
          />
          <WorkspaceCard
            workspace="advancement"
            title="Advancement"
            description="Donor meetings, notes capture, and gift officer tools"
            icon={<Users className="h-7 w-7 text-shakespeare-400" />}
            isActive={workspace === 'advancement'}
            onClick={() => handleSelect('advancement')}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
