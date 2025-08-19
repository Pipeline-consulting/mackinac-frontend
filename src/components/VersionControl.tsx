import React, { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from './ui/alert-dialog';
import { RotateCcw, Clock } from 'lucide-react';
import { AgentVersion } from '../types/version';
import { versionControl } from '../utils/versionControl';
import { toast } from '../hooks/use-toast';

interface VersionControlProps {
  agentId: string;
  currentName: string;
  currentDescription: string;
  currentInstructions: string;
  onRevert: (version: AgentVersion) => void;
  hasUnsavedChanges: boolean;
}

export function VersionControl({ 
  agentId, 
  currentName, 
  currentDescription, 
  currentInstructions, 
  onRevert,
  hasUnsavedChanges 
}: VersionControlProps) {
  const [versions, setVersions] = useState<AgentVersion[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<AgentVersion | null>(null);
  const [showRevertDialog, setShowRevertDialog] = useState(false);

  useEffect(() => {
    loadVersions();
  }, [agentId]);

  const loadVersions = () => {
    const loadedVersions = versionControl.getVersions(agentId);
    setVersions(loadedVersions);
  };

  const handleRevert = () => {
    if (!selectedVersion) return;
    
    onRevert(selectedVersion);
    setShowRevertDialog(false);
    setSelectedVersion(null);
    
    toast({
      title: "Reverted",
      description: `Successfully reverted to Version ${selectedVersion.version}`,
    });
  };

  const isCurrentVersion = (version: AgentVersion) => {
    return version.name === currentName && 
           version.description === currentDescription && 
           version.instructions === currentInstructions;
  };

  if (versions.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <Clock className="mx-auto h-12 w-12 mb-4 opacity-50" />
        <p className="text-lg font-medium mb-2">No versions yet</p>
        <p className="text-sm">Versions will appear here after you save changes to your agent.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {versions.map((version) => {
        const isCurrent = isCurrentVersion(version);
        
        return (
          <div 
            key={version.id}
            className={`p-4 border rounded-lg transition-colors ${
              isCurrent 
                ? 'border-shakespeare-500 bg-shakespeare-50/50' 
                : 'border-border hover:border-shakespeare-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium">
                    Version {version.version}
                    {isCurrent && (
                      <span className="ml-2 px-2 py-1 text-xs bg-shakespeare-500 text-white rounded-full">
                        Current
                      </span>
                    )}
                  </h3>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  <span title={versionControl.formatTimestamp(version.timestamp)}>
                    {versionControl.getRelativeTime(version.timestamp)}
                  </span>
                </p>
                {version.name && (
                  <p className="text-sm text-foreground mt-2 font-medium">
                    {version.name}
                  </p>
                )}
                {version.description && (
                  <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                    {version.description}
                  </p>
                )}
              </div>
              
              {!isCurrent && (
                <AlertDialog open={showRevertDialog && selectedVersion?.id === version.id} onOpenChange={setShowRevertDialog}>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedVersion(version)}
                      className="flex items-center gap-2"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Revert
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Revert to Version {version.version}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will replace your current agent configuration with the data from Version {version.version} saved on {versionControl.formatTimestamp(version.timestamp)}.
                        {hasUnsavedChanges && (
                          <div className="mt-2 p-2 bg-destructive/10 text-destructive text-sm rounded border">
                            ⚠️ You have unsaved changes that will be lost.
                          </div>
                        )}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={handleRevert}>
                        Revert
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}