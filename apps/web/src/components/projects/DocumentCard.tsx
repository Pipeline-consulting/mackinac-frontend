import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, Pencil, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ProjectDocument, useProjects } from "@/contexts/ProjectsContext";
import { formatDistanceToNow } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface DocumentCardProps {
  document: ProjectDocument;
  projectId: string;
}

export function DocumentCard({ document, projectId }: DocumentCardProps) {
  const navigate = useNavigate();
  const { updateDocument, deleteDocument } = useProjects();
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [title, setTitle] = useState(document.title);
  const [description, setDescription] = useState(document.description || "");

  const handleClick = () => {
    navigate(`/projects/${projectId}/documents/${document.id}`);
  };

  const handleEditClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setTitle(document.title);
    setDescription(document.description || "");
    setIsEditOpen(true);
  };

  const handleSave = () => {
    updateDocument(document.id, { 
      title: title.trim() || document.title,
      description: description.trim()
    });
    setIsEditOpen(false);
  };

  const handleDelete = () => {
    deleteDocument(document.id);
    setIsDeleteOpen(false);
  };

  const getStatusColor = (status: ProjectDocument["status"]) => {
    switch (status) {
      case "complete":
        return "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200";
      case "generating":
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200";
      case "draft":
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  return (
    <>
      <Card
        className="cursor-pointer transition-all hover:shadow-md hover:border-primary/20 group"
        onClick={handleClick}
      >
        <CardContent className="p-4">
          <div className="flex items-center gap-4">
            {/* Icon */}
            <FileText className="h-5 w-5 text-muted-foreground flex-shrink-0" />
            
            {/* Title */}
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-foreground truncate">
                {document.title}
              </h3>
            </div>

            {/* Status */}
            <Badge className={`text-xs flex-shrink-0 ${getStatusColor(document.status)}`}>
              {document.status === "complete" ? "Complete" : document.status === "generating" ? "Generating..." : "Draft"}
            </Badge>

            {/* Word count */}
            <div className="text-sm text-muted-foreground flex-shrink-0 w-24 text-right">
              {document.wordCount > 0 ? (
                <span>{document.wordCount.toLocaleString()} words</span>
              ) : (
                <span>No content</span>
              )}
            </div>

            {/* Updated time */}
            <span className="text-xs text-muted-foreground flex-shrink-0 w-36 text-right hidden sm:block">
              Updated {formatDistanceToNow(new Date(document.updatedAt), { addSuffix: true })}
            </span>

            {/* Edit button */}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
              onClick={handleEditClick}
            >
              <Pencil className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Document</DialogTitle>
            <DialogDescription>
              Update the document title and description.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Document title"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add a description..."
                rows={3}
              />
            </div>
          </div>

          <DialogFooter className="flex justify-between sm:justify-between">
            <Button
              variant="destructive"
              onClick={() => {
                setIsEditOpen(false);
                setIsDeleteOpen(true);
              }}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setIsEditOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSave}>
                Save Changes
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Document</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{document.title}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
