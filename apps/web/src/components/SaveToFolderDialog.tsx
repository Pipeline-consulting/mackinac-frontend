import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Plus, FolderOpen } from "lucide-react";
import { useSavedFolders } from "../contexts/SavedFoldersContext";

interface SaveToFolderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  regulationId: string;
  currentFolderId?: string;
  onSave: (folderId: string) => void;
}

export function SaveToFolderDialog({ 
  open, 
  onOpenChange, 
  regulationId, 
  currentFolderId, 
  onSave 
}: SaveToFolderDialogProps) {
  const { folders, createFolder } = useSavedFolders();
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");

  const handleCreateFolder = () => {
    if (newFolderName.trim()) {
      const newFolderId = createFolder(newFolderName.trim());
      onSave(newFolderId);
      setNewFolderName("");
      setIsCreatingFolder(false);
      onOpenChange(false);
    }
  };

  const handleSelectFolder = (folderId: string) => {
    onSave(folderId);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Save to Folder</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          {/* Existing Folders */}
          <div className={`grid gap-2 ${folders.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {folders.map((folder) => (
              <Button
                key={folder.id}
                variant={currentFolderId === folder.id ? "default" : "outline"}
                className={`h-auto p-4 flex flex-col items-center gap-2 ${
                  currentFolderId === folder.id 
                    ? "bg-shakespeare-500 text-white hover:bg-shakespeare-600 border-shakespeare-500" 
                    : "hover:bg-shakespeare-100 hover:text-shakespeare-600 hover:border-shakespeare-300"
                }`}
                onClick={() => handleSelectFolder(folder.id)}
              >
                <FolderOpen className="h-5 w-5" />
                <span className="text-sm font-medium">{folder.name}</span>
                <span className="text-xs text-muted-foreground">
                  {folder.regulationIds.length} items
                </span>
              </Button>
            ))}
          </div>

          {/* Create New Folder */}
          {!isCreatingFolder ? (
            <Button
              variant="outline"
              className="w-full h-auto p-4 flex flex-col items-center gap-2 border-dashed hover:bg-shakespeare-100 hover:text-shakespeare-600 hover:border-shakespeare-300"
              onClick={() => setIsCreatingFolder(true)}
            >
              <Plus className="h-5 w-5" />
              <span className="text-sm">Create New Folder</span>
            </Button>
          ) : (
            <div className="space-y-2">
              <Input
                placeholder="Folder name"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleCreateFolder();
                  }
                  if (e.key === 'Escape') {
                    setIsCreatingFolder(false);
                    setNewFolderName("");
                  }
                }}
                autoFocus
              />
              <div className="flex gap-2">
                <Button 
                  size="sm" 
                  variant="outline" 
                  className="flex-1"
                  onClick={() => {
                    setIsCreatingFolder(false);
                    setNewFolderName("");
                  }}
                >
                  Cancel
                </Button>
                <Button size="sm" className="flex-1" onClick={handleCreateFolder}>
                  Create
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
