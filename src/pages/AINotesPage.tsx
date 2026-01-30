import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar as CalendarIcon, StickyNote, ChevronRight, Plus, X, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format, isToday, isPast, parseISO, setHours, setMinutes } from "date-fns";
import { toast } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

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

interface QuestionTemplate {
  id: string;
  meeting_type: string;
  questions: any[];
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
          <CalendarIcon className="h-5 w-5 text-primary" />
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

// Time options for the time picker
const timeOptions = [
  "06:00", "06:30", "07:00", "07:30", "08:00", "08:30", "09:00", "09:30",
  "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30",
  "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30",
  "18:00", "18:30", "19:00", "19:30", "20:00", "20:30", "21:00"
];

function formatTimeOption(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  const date = setMinutes(setHours(new Date(), hours), minutes);
  return format(date, "h:mm a");
}

function CreateMeetingForm({ onClose, onSuccess }: { onClose: () => void; onSuccess: (eventId: string, templateId: string | null, customQuestions: string[]) => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [donorName, setDonorName] = useState("");
  const [questionTemplateId, setQuestionTemplateId] = useState("");
  const [customQuestions, setCustomQuestions] = useState<string[]>([]);
  const [newQuestion, setNewQuestion] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedTime, setSelectedTime] = useState("10:00");
  const [duration, setDuration] = useState("60");
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

  // Fetch question templates
  const { data: templates = [] } = useQuery({
    queryKey: ["question-templates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("meeting_question_templates")
        .select("*")
        .order("meeting_type");
      
      if (error) throw error;
      return data as QuestionTemplate[];
    }
  });

  // When template is selected, populate customQuestions
  const handleTemplateChange = (templateId: string) => {
    setQuestionTemplateId(templateId);
    const template = templates.find(t => t.id === templateId);
    if (template) {
      setCustomQuestions([...template.questions]);
    } else {
      setCustomQuestions([]);
    }
  };

  const handleQuestionChange = (index: number, value: string) => {
    const updated = [...customQuestions];
    updated[index] = value;
    setCustomQuestions(updated);
  };

  const handleDeleteQuestion = (index: number) => {
    setCustomQuestions(customQuestions.filter((_, i) => i !== index));
  };

  const handleAddQuestion = () => {
    if (newQuestion.trim()) {
      setCustomQuestions([...customQuestions, newQuestion.trim()]);
      setNewQuestion("");
    }
  };

  const handleAddQuestionKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddQuestion();
    }
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("Not authenticated");
      if (!donorName.trim()) throw new Error("Donor name is required");
      
      const [hours, minutes] = selectedTime.split(":").map(Number);
      const scheduledAt = setMinutes(setHours(selectedDate, hours), minutes);
      const selectedTemplate = templates.find(t => t.id === questionTemplateId);
      
      const { data, error } = await supabase
        .from("meeting_events")
        .insert({
          title: title || `Meeting with ${donorName}`,
          donor_name: donorName.trim(),
          meeting_type: selectedTemplate?.meeting_type || null,
          scheduled_at: scheduledAt.toISOString(),
          duration_minutes: parseInt(duration),
          user_id: user.id,
          status: "scheduled"
        })
        .select()
        .single();
      
      if (error) throw error;
      return { event: data, templateId: questionTemplateId || null, customQuestions };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["meeting-events"] });
      toast.success("Meeting created");
      onSuccess(result.event.id, result.templateId, result.customQuestions);
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to create meeting");
      console.error(error);
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!donorName.trim()) {
      toast.error("Donor name is required");
      return;
    }
    createMutation.mutate();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="donor">Donor Name</Label>
        <Input
          id="donor"
          placeholder="e.g., Margaret Chen"
          value={donorName}
          onChange={(e) => setDonorName(e.target.value)}
          required
          autoFocus
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="title">Meeting Title</Label>
        <Input
          id="title"
          placeholder="e.g., Coffee Meeting - Annual Fund Discussion"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          Optional. Defaults to "Meeting with [Donor Name]"
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="questions">Questions Template</Label>
        <Select value={questionTemplateId} onValueChange={handleTemplateChange}>
          <SelectTrigger>
            <SelectValue placeholder="Select a question set..." />
          </SelectTrigger>
          <SelectContent>
            {templates.length === 0 ? (
              <SelectItem value="none" disabled>No templates available</SelectItem>
            ) : (
              templates.map((template) => (
                <SelectItem key={template.id} value={template.id}>
                  {template.meeting_type} ({template.questions.length} questions)
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>

      {/* Editable Questions List */}
      {customQuestions.length > 0 && (
        <div className="space-y-3">
          <Label>Questions</Label>
          <div className="space-y-2">
            {customQuestions.map((question, index) => (
              <div key={index} className="flex items-start gap-2">
                <Input
                  value={question}
                  onChange={(e) => handleQuestionChange(index, e.target.value)}
                  className="flex-1 text-sm"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0 h-10 w-10 text-muted-foreground hover:text-destructive"
                  onClick={() => handleDeleteQuestion(index)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add New Question */}
      {questionTemplateId && (
        <div className="flex items-center gap-2">
          <Input
            placeholder="Add a question..."
            value={newQuestion}
            onChange={(e) => setNewQuestion(e.target.value)}
            onKeyDown={handleAddQuestionKeyDown}
            className="flex-1 text-sm"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="shrink-0 h-10 w-10"
            onClick={handleAddQuestion}
            disabled={!newQuestion.trim()}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      )}

      <div className="space-y-4">
        <div className="space-y-2">
          <Label>Date</Label>
          <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  "w-full justify-start text-left font-normal",
                  !selectedDate && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {selectedDate ? format(selectedDate, "EEEE, MMMM d, yyyy") : <span>Pick a date</span>}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={(date) => {
                  if (date) {
                    setSelectedDate(date);
                    setIsDatePickerOpen(false);
                  }
                }}
                initialFocus
                className={cn("p-3 pointer-events-auto")}
              />
            </PopoverContent>
          </Popover>
        </div>
        
        <div className="space-y-2">
          <Label htmlFor="time">Time</Label>
          <Select value={selectedTime} onValueChange={setSelectedTime}>
            <SelectTrigger>
              <SelectValue>{formatTimeOption(selectedTime)}</SelectValue>
            </SelectTrigger>
            <SelectContent className="max-h-60">
              {timeOptions.map((time) => (
                <SelectItem key={time} value={time}>
                  {formatTimeOption(time)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        
        <div className="space-y-2">
          <Label htmlFor="duration">Duration</Label>
          <Select value={duration} onValueChange={setDuration}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="15">15 minutes</SelectItem>
              <SelectItem value="30">30 minutes</SelectItem>
              <SelectItem value="45">45 minutes</SelectItem>
              <SelectItem value="60">1 hour</SelectItem>
              <SelectItem value="90">1.5 hours</SelectItem>
              <SelectItem value="120">2 hours</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="pt-2">
        <Button type="submit" className="w-full" disabled={createMutation.isPending}>
          {createMutation.isPending ? "Creating..." : "Create Meeting"}
        </Button>
      </div>
    </form>
  );
}

function CreateMeetingScreen({ onClose, onCreated }: { onClose: () => void; onCreated: (eventId: string, templateId: string | null, customQuestions: string[]) => void }) {
  const isMobile = useIsMobile();

  if (isMobile) {
    // Fullscreen on mobile
    return (
      <div className="fixed inset-0 z-50 bg-background flex flex-col overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-border shrink-0">
          <h1 className="text-lg font-semibold">New Meeting</h1>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 pb-24">
          <CreateMeetingForm onClose={onClose} onSuccess={onCreated} />
        </div>
      </div>
    );
  }

  // Modal on desktop
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="relative z-50 bg-background rounded-lg shadow-lg w-full max-w-md mx-4 max-h-[90vh] overflow-auto">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="text-lg font-semibold">New Meeting</h2>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>
        <div className="p-4">
          <CreateMeetingForm onClose={onClose} onSuccess={onCreated} />
        </div>
      </div>
    </div>
  );
}

export default function AINotesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const handleMeetingCreated = (eventId: string, templateId: string | null, customQuestions: string[]) => {
    setIsCreateOpen(false);
    // Navigate to the event detail page with the template ID and custom questions
    navigate(`/ai-notes/${eventId}`, { state: { templateId, customQuestions } });
  };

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

  const isMobile = useIsMobile();

  return (
    <div className="px-4 py-6 md:px-6 max-w-3xl mx-auto space-y-6 pb-32 md:pb-6">
      {/* Header */}
      <header className="flex items-start justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-foreground">Meeting Notes</h1>
          <p className="text-sm text-muted-foreground">Record and transcribe your donor meetings</p>
        </div>
        {/* Only show header button on desktop */}
        {!isMobile && (
          <Button onClick={() => setIsCreateOpen(true)} size="sm">
            <Plus className="h-4 w-4 mr-2" />
            New Meeting
          </Button>
        )}
      </header>

      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground">Loading meetings...</div>
      ) : meetings.length === 0 ? (
        <Card className="p-8 text-center">
          <CalendarIcon className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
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

      {/* Floating New Meeting button on mobile - positioned above bottom nav */}
      {isMobile && (
        <div className="fixed bottom-20 left-0 right-0 z-40 px-4 safe-area-inset-bottom">
          <Button 
            onClick={() => setIsCreateOpen(true)} 
            className="w-full h-12 text-base font-medium shadow-lg"
          >
            <Plus className="h-5 w-5 mr-2" />
            New Meeting
          </Button>
        </div>
      )}

      {isCreateOpen && (
        <CreateMeetingScreen 
          onClose={() => setIsCreateOpen(false)} 
          onCreated={handleMeetingCreated}
        />
      )}
    </div>
  );
}
