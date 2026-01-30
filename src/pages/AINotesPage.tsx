import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, StickyNote, ChevronRight, Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, isToday, isPast, parseISO } from "date-fns";
import { toast } from "sonner";

interface MeetingEvent {
  id: string;
  title: string;
  scheduled_at: string;
  duration_minutes: number;
  meeting_type: string | null;
  donor_name: string | null;
  status: string;
  hasNotes?: boolean;
}

function EventCard({ event }: { event: MeetingEvent }) {
  const navigate = useNavigate();
  const scheduledDate = parseISO(event.scheduled_at);
  const timeStr = isToday(scheduledDate) 
    ? format(scheduledDate, "h:mm a")
    : format(scheduledDate, "MMM d, h:mm a");
  
  const durationStr = event.duration_minutes >= 60 
    ? `${(event.duration_minutes / 60).toFixed(event.duration_minutes % 60 === 0 ? 0 : 1)} hr`
    : `${event.duration_minutes} min`;

  const handleClick = () => {
    navigate(`/ai-notes/${event.id}`);
  };

  return (
    <Card 
      className="p-4 hover:bg-muted/50 transition-colors cursor-pointer active:scale-[0.98] touch-manipulation"
      onClick={handleClick}
    >
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-primary/10 rounded-xl shrink-0">
          <Calendar className="h-5 w-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-foreground text-sm leading-tight line-clamp-2">
            {event.title}
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            {timeStr} · {durationStr}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {event.hasNotes ? (
            <div className="p-1.5 bg-primary/10 rounded-full">
              <StickyNote className="h-4 w-4 text-primary" />
            </div>
          ) : (
            <ChevronRight className="h-5 w-5 text-muted-foreground/50" />
          )}
        </div>
      </div>
    </Card>
  );
}

function CreateMeetingDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [donorName, setDonorName] = useState("");
  const [meetingType, setMeetingType] = useState("general");
  const [scheduledAt, setScheduledAt] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [duration, setDuration] = useState("60");

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("Not authenticated");
      
      const { data, error } = await supabase
        .from("meeting_events")
        .insert({
          title: title || `Meeting with ${donorName}`,
          donor_name: donorName || null,
          meeting_type: meetingType,
          scheduled_at: new Date(scheduledAt).toISOString(),
          duration_minutes: parseInt(duration),
          user_id: user.id,
          status: "scheduled"
        })
        .select()
        .single();
      
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meeting-events"] });
      toast.success("Meeting created");
      onOpenChange(false);
      resetForm();
    },
    onError: (error) => {
      toast.error("Failed to create meeting");
      console.error(error);
    }
  });

  const resetForm = () => {
    setTitle("");
    setDonorName("");
    setMeetingType("general");
    setScheduledAt(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
    setDuration("60");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New Meeting</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">Meeting Title</Label>
            <Input
              id="title"
              placeholder="e.g., Coffee with Margaret Chen"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="donor">Donor Name (optional)</Label>
            <Input
              id="donor"
              placeholder="e.g., Margaret Chen"
              value={donorName}
              onChange={(e) => setDonorName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="type">Meeting Type</Label>
            <Select value={meetingType} onValueChange={setMeetingType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="general">General</SelectItem>
                <SelectItem value="capital_campaign">Capital Campaign</SelectItem>
                <SelectItem value="annual_fund">Annual Fund</SelectItem>
                <SelectItem value="stewardship">Stewardship</SelectItem>
                <SelectItem value="cultivation">Cultivation</SelectItem>
                <SelectItem value="estate_planning">Estate Planning</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="datetime">Date & Time</Label>
              <Input
                id="datetime"
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                required
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="duration">Duration</Label>
              <Select value={duration} onValueChange={setDuration}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="15">15 min</SelectItem>
                  <SelectItem value="30">30 min</SelectItem>
                  <SelectItem value="45">45 min</SelectItem>
                  <SelectItem value="60">1 hour</SelectItem>
                  <SelectItem value="90">1.5 hours</SelectItem>
                  <SelectItem value="120">2 hours</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button type="submit" className="w-full" disabled={createMutation.isPending}>
            {createMutation.isPending ? "Creating..." : "Create Meeting"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AINotesPage() {
  const { user } = useAuth();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Fetch meetings from database
  const { data: meetings = [], isLoading } = useQuery({
    queryKey: ["meeting-events", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      
      const { data: events, error } = await supabase
        .from("meeting_events")
        .select("*")
        .eq("user_id", user.id)
        .order("scheduled_at", { ascending: false });
      
      if (error) throw error;

      // Check which events have notes
      const { data: notes } = await supabase
        .from("meeting_notes")
        .select("meeting_event_id")
        .eq("user_id", user.id);

      const eventIdsWithNotes = new Set(notes?.map(n => n.meeting_event_id) || []);

      return events.map(event => ({
        ...event,
        hasNotes: eventIdsWithNotes.has(event.id)
      })) as MeetingEvent[];
    },
    enabled: !!user?.id
  });

  // Separate today's and past events
  const todaysEvents = meetings.filter(e => isToday(parseISO(e.scheduled_at)));
  const upcomingEvents = meetings.filter(e => !isToday(parseISO(e.scheduled_at)) && !isPast(parseISO(e.scheduled_at)));
  const pastEvents = meetings.filter(e => isPast(parseISO(e.scheduled_at)) && !isToday(parseISO(e.scheduled_at)));

  return (
    <div className="px-4 py-6 md:px-6 max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <header className="flex items-start justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-foreground">Meeting Notes</h1>
          <p className="text-sm text-muted-foreground">Record and transcribe your donor meetings</p>
        </div>
        <Button onClick={() => setIsCreateOpen(true)} size="sm">
          <Plus className="h-4 w-4 mr-2" />
          New Meeting
        </Button>
      </header>

      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Loading meetings...</div>
      ) : meetings.length === 0 ? (
        <Card className="p-8 text-center">
          <Calendar className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
          <h3 className="font-medium text-foreground mb-2">No meetings yet</h3>
          <p className="text-sm text-muted-foreground mb-4">
            Create your first meeting to start taking notes
          </p>
          <Button onClick={() => setIsCreateOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Create Meeting
          </Button>
        </Card>
      ) : (
        <>
          {/* Today's Events */}
          {todaysEvents.length > 0 && (
            <section>
              <div className="flex items-center gap-2 mb-3">
                <h2 className="text-base font-semibold text-foreground">Today</h2>
                <Badge variant="secondary" className="text-xs px-2 py-0.5">
                  {todaysEvents.length}
                </Badge>
              </div>
              <div className="space-y-2">
                {todaysEvents.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            </section>
          )}

          {/* Upcoming Events */}
          {upcomingEvents.length > 0 && (
            <section>
              <div className="flex items-center gap-2 mb-3">
                <h2 className="text-base font-semibold text-foreground">Upcoming</h2>
                <Badge variant="secondary" className="text-xs px-2 py-0.5">
                  {upcomingEvents.length}
                </Badge>
              </div>
              <div className="space-y-2">
                {upcomingEvents.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            </section>
          )}

          {/* Past Events */}
          {pastEvents.length > 0 && (
            <section>
              <div className="flex items-center gap-2 mb-3">
                <h2 className="text-base font-semibold text-muted-foreground">Past Events</h2>
              </div>
              <div className="space-y-2">
                {pastEvents.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <CreateMeetingDialog open={isCreateOpen} onOpenChange={setIsCreateOpen} />
    </div>
  );
}
