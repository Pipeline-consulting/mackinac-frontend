import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ThumbsUp, ThumbsDown, MessageSquare, User, Calendar } from "lucide-react";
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
  const [filter, setFilter] = useState<"all" | "positive" | "negative">("all");
  const [selectedFeedback, setSelectedFeedback] = useState<FeedbackItem | null>(null);

  useEffect(() => {
    loadFeedback();
  }, []);

  const loadFeedback = async () => {
    try {
      setLoading(true);
      
      // Get feedback without profiles for now
      const { data, error } = await supabase
        .from("message_feedback")
        .select("*")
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

  const filteredFeedback = feedback.filter((item) => {
    if (filter === "all") return true;
    return item.feedback_type === filter;
  });

  const positiveCount = feedback.filter(f => f.feedback_type === "positive").length;
  const negativeCount = feedback.filter(f => f.feedback_type === "negative").length;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold">User Feedback</h1>
        <p className="text-muted-foreground">
          Monitor user feedback to improve AI responses and user experience.
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Feedback</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{feedback.length}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Positive</CardTitle>
            <ThumbsUp className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{positiveCount}</div>
            <p className="text-xs text-muted-foreground">
              {feedback.length > 0 ? Math.round((positiveCount / feedback.length) * 100) : 0}% of total
            </p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Negative</CardTitle>
            <ThumbsDown className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{negativeCount}</div>
            <p className="text-xs text-muted-foreground">
              {feedback.length > 0 ? Math.round((negativeCount / feedback.length) * 100) : 0}% of total
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter Buttons */}
      <div className="flex gap-2">
        <Button 
          variant={filter === "all" ? "default" : "outline"}
          size="sm"
          onClick={() => setFilter("all")}
        >
          All Feedback
        </Button>
        <Button 
          variant={filter === "positive" ? "default" : "outline"}
          size="sm"
          onClick={() => setFilter("positive")}
        >
          <ThumbsUp className="h-3 w-3 mr-1" />
          Positive
        </Button>
        <Button 
          variant={filter === "negative" ? "default" : "outline"}
          size="sm"
          onClick={() => setFilter("negative")}
        >
          <ThumbsDown className="h-3 w-3 mr-1" />
          Negative
        </Button>
      </div>

      {/* Feedback Cards Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      ) : filteredFeedback.length === 0 ? (
        <Card>
          <CardContent className="text-center py-12 text-muted-foreground">
            No feedback entries found.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredFeedback.map((item) => (
            <Card 
              key={item.id} 
              className="cursor-pointer hover:shadow-lg transition-shadow"
              onClick={() => setSelectedFeedback(item)}
            >
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between mb-2">
                  <Badge variant={item.feedback_type === "positive" ? "default" : "destructive"}>
                    {item.feedback_type === "positive" ? (
                      <ThumbsUp className="h-3 w-3 mr-1" />
                    ) : (
                      <ThumbsDown className="h-3 w-3 mr-1" />
                    )}
                    {item.feedback_type}
                  </Badge>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    {formatLocalDateTime(item.created_at)}
                  </div>
                </div>
                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                  <User className="h-3 w-3" />
                  {item.profiles?.name || item.profiles?.email || "Anonymous"}
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm line-clamp-3 text-muted-foreground">
                  {item.user_message}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Feedback Detail Dialog */}
      <Dialog open={!!selectedFeedback} onOpenChange={() => setSelectedFeedback(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          {selectedFeedback && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between mb-2">
                  <Badge variant={selectedFeedback.feedback_type === "positive" ? "default" : "destructive"}>
                    {selectedFeedback.feedback_type === "positive" ? (
                      <ThumbsUp className="h-3 w-3 mr-1" />
                    ) : (
                      <ThumbsDown className="h-3 w-3 mr-1" />
                    )}
                    {selectedFeedback.feedback_type}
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