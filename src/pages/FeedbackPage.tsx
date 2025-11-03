import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import { ThumbsDown, MessageSquare, User, Calendar, Eye } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { formatLocalDateTime } from "@/utils/dateUtils";

interface FeedbackItem {
  id: string;
  user_id: string;
  conversation_id: string;
  user_message: string;
  agent_response: string;
  feedback_type: string;
  feedback_text?: string;
  created_at: string;
  resolved: boolean;
  profiles?: {
    name?: string;
    email?: string;
  };
}

export default function FeedbackPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFeedback, setSelectedFeedback] = useState<FeedbackItem | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  useEffect(() => {
    loadFeedback();
  }, []);

  const loadFeedback = async () => {
    try {
      setLoading(true);
      
      // Get feedback without profiles for now, filter out resolved items
      const { data, error } = await supabase
        .from("message_feedback")
        .select("*")
        .eq("resolved", false)
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Get profiles for each user
      if (data && data.length > 0) {
        const userIds = [...new Set(data.map(item => item.user_id))];
        const { data: profilesData } = await supabase
          .from("profiles")
          .select("id, name, email")
          .in("id", userIds);

        // Combine feedback with profiles
        const feedbackWithProfiles = data.map(item => ({
          ...item,
          profiles: profilesData?.find(profile => profile.id === item.user_id)
        }));

        setFeedback(feedbackWithProfiles);
      } else {
        setFeedback(data || []);
      }
    } catch (error) {
      console.error("Error loading feedback:", error);
      toast({
        title: "Error",
        description: "Failed to load feedback data",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResolve = async (id: string) => {
    try {
      const { error } = await supabase
        .from("message_feedback")
        .update({ resolved: true })
        .eq("id", id);

      if (error) throw error;

      // Remove the item from the list
      setFeedback(prev => prev.filter(item => item.id !== id));
      
      toast({
        title: "Success",
        description: "Feedback marked as resolved",
      });
    } catch (error) {
      console.error("Error resolving feedback:", error);
      toast({
        title: "Error",
        description: "Failed to resolve feedback",
        variant: "destructive",
      });
    }
  };

  // Pagination calculations
  const totalPages = Math.ceil(feedback.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentFeedback = feedback.slice(startIndex, endIndex);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">User Feedback</h1>
        <p className="text-muted-foreground">
          Monitor user feedback to improve AI responses and user experience.
        </p>
      </div>

      {/* Stats Card */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Feedback</CardTitle>
          <MessageSquare className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{feedback.length}</div>
        </CardContent>
      </Card>


      {/* Feedback Table */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      ) : feedback.length === 0 ? (
        <Card>
          <CardContent className="text-center py-12 text-muted-foreground">
            No feedback entries found.
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[60px]">
                      <span className="sr-only">Resolve</span>
                    </TableHead>
                    <TableHead className="w-[200px]">User</TableHead>
                    <TableHead className="w-[180px]">Date</TableHead>
                    <TableHead>User Message</TableHead>
                    <TableHead>Feedback Comment</TableHead>
                    <TableHead className="w-[100px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {currentFeedback.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="flex items-center justify-center">
                          <Checkbox
                            id={`resolve-${item.id}`}
                            onCheckedChange={() => handleResolve(item.id)}
                            className="h-5 w-5"
                          />
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-muted-foreground" />
                          <span className="text-sm">
                            {item.profiles?.name || item.profiles?.email || "Anonymous"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Calendar className="h-4 w-4" />
                          {formatLocalDateTime(item.created_at)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm line-clamp-2">
                          {item.user_message}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm line-clamp-2">
                          {item.feedback_text || "-"}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedFeedback(item)}
                        >
                          <Eye className="h-4 w-4 mr-1" />
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Pagination */}
          {totalPages > 1 && (
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    className={currentPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
                
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                  <PaginationItem key={page}>
                    <PaginationLink
                      onClick={() => setCurrentPage(page)}
                      isActive={currentPage === page}
                      className="cursor-pointer"
                    >
                      {page}
                    </PaginationLink>
                  </PaginationItem>
                ))}
                
                <PaginationItem>
                  <PaginationNext
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    className={currentPage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          )}
        </>
      )}

      {/* Feedback Detail Dialog */}
      <Dialog open={!!selectedFeedback} onOpenChange={() => setSelectedFeedback(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          {selectedFeedback && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between mb-2">
                  <Badge variant="destructive">
                    <ThumbsDown className="h-3 w-3 mr-1" />
                    Feedback
                  </Badge>
                  <div className="flex items-center gap-1 text-sm text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    {formatLocalDateTime(selectedFeedback.created_at)}
                  </div>
                </div>
                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                  <User className="h-3 w-3" />
                  {selectedFeedback.profiles?.name || selectedFeedback.profiles?.email || "Anonymous"}
                </div>
              </DialogHeader>

              <div className="space-y-4 mt-4">
                {/* User Message */}
                <div>
                  <h4 className="text-sm font-medium mb-2">User Message:</h4>
                  <div className="text-sm bg-muted p-3 rounded">
                    {selectedFeedback.user_message}
                  </div>
                </div>

                {/* AI Response */}
                <div>
                  <h4 className="text-sm font-medium mb-2">AI Response:</h4>
                  <div className="text-sm bg-muted p-3 rounded">
                    {selectedFeedback.agent_response}
                  </div>
                </div>

                {/* Feedback Text */}
                {selectedFeedback.feedback_text && (
                  <div>
                    <h4 className="text-sm font-medium mb-2">User Feedback:</h4>
                    <div className="text-sm p-3 border rounded bg-background">
                      {selectedFeedback.feedback_text}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}