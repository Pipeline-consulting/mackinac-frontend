import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ThumbsDown, MessageSquare, User, Calendar, Eye, CheckCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { formatLocalDateTime } from "@/utils/dateUtils";
import { StandardTable, type ColumnDef } from '@/components/standard-table';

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

  const feedbackColumns: ColumnDef<FeedbackItem>[] = [
    {
      id: 'user',
      header: 'User',
      className: 'w-[200px]',
      cell: (item) => (
        <div className="flex items-center gap-2">
          <User className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm">
            {item.profiles?.name || item.profiles?.email || "Anonymous"}
          </span>
        </div>
      ),
    },
    {
      id: 'date',
      header: 'Date',
      className: 'w-[180px]',
      hideOnMobile: true,
      cell: (item) => (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Calendar className="h-4 w-4" />
          {formatLocalDateTime(item.created_at)}
        </div>
      ),
    },
    {
      id: 'user_message',
      header: 'User Message',
      cell: (item) => <p className="text-sm line-clamp-2">{item.user_message}</p>,
    },
    {
      id: 'feedback_text',
      header: 'Feedback Comment',
      hideOnMobile: true,
      cell: (item) => <p className="text-sm line-clamp-2">{item.feedback_text || "-"}</p>,
    },
  ];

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
      <StandardTable
        data={currentFeedback}
        columns={feedbackColumns}
        keyField="id"
        loading={loading}
        emptyMessage="No feedback entries found."
        actions={[
          { label: 'View', icon: Eye, onClick: (item) => setSelectedFeedback(item) },
          { label: 'Resolve', icon: CheckCircle, onClick: (item) => handleResolve(item.id) },
        ]}
        pagination={totalPages > 1 ? {
          currentPage,
          totalPages,
          totalCount: feedback.length,
          itemsPerPage,
          onPageChange: setCurrentPage,
        } : undefined}
        showViewToggle={false}
      />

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