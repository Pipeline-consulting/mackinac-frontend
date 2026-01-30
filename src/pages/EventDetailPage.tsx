import { useState, useCallback, useEffect } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, Calendar, Clock, User, FileText, ChevronDown, ChevronUp, Square, Send, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RecordingBar } from "@/components/ai-notes/RecordingBar";
import { QuestionCarousel } from "@/components/ai-notes/QuestionCarousel";
import { ResultsList } from "@/components/ai-notes/ResultsList";
import { ProcessingReveal } from "@/components/ai-notes/ProcessingReveal";
import { SendNotesView } from "@/components/ai-notes/SendNotesView";
import { useVoiceRecording } from "@/hooks/useVoiceRecording";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

interface MeetingEvent {
  id: string;
  title: string;
  scheduled_at: string;
  duration_minutes: number;
  meeting_type: string | null;
  donor_name: string | null;
  status: string;
}

interface QuestionTemplate {
  id: string;
  meeting_type: string;
  questions: string[];
}

const defaultQuestions = [
  "What were the donor's primary interests discussed in this meeting?",
  "What is their current capacity and inclination to give?",
  "What personal connections or motivations drive their philanthropy?",
  "Are there specific programs or initiatives that excite them?",
  "What are the agreed-upon next steps?",
  "When should we schedule the next touchpoint?",
];

type ViewState = 'recording' | 'processing-reveal' | 'results' | 'send';

export default function EventDetailPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [isTranscriptOpen, setIsTranscriptOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [recordingQuestionIndex, setRecordingQuestionIndex] = useState<number | null>(null);
  const [viewState, setViewState] = useState<ViewState | null>(null); // Start as null until we know if notes exist
  
  // Get template ID and custom questions from navigation state (passed when creating a new meeting)
  const templateIdFromState = location.state?.templateId as string | undefined;
  const customQuestionsFromState = location.state?.customQuestions as string[] | undefined;

  // Fetch the meeting event
  const { data: event, isLoading: isLoadingEvent } = useQuery({
    queryKey: ["meeting-event", eventId],
    queryFn: async () => {
      if (!eventId) return null;
      
      const { data, error } = await supabase
        .from("meeting_events")
        .select("*")
        .eq("id", eventId)
        .single();
      
      if (error) throw error;
      return data as MeetingEvent;
    },
    enabled: !!eventId
  });

  // Fetch existing meeting notes to determine initial view state
  const { data: existingNotes, isLoading: isLoadingNotes } = useQuery({
    queryKey: ["meeting-notes", eventId, user?.id],
    queryFn: async () => {
      if (!eventId || !user?.id) return null;
      
      const { data, error } = await supabase
        .from("meeting_notes")
        .select("transcript, answered_questions, recording_duration")
        .eq("meeting_event_id", eventId)
        .eq("user_id", user.id)
        .maybeSingle();
      
      if (error) throw error;
      return data;
    },
    enabled: !!eventId && !!user?.id
  });

  // Convert existing notes to initial values for the hook
  const initialAnsweredQuestions = existingNotes?.answered_questions 
    ? new Map(
        (existingNotes.answered_questions as Array<{ index: number; excerpt: string }>)
          .map(q => [q.index, q.excerpt])
      )
    : undefined;
  const initialTranscript = existingNotes?.transcript || '';
  const initialRecordingDuration = existingNotes?.recording_duration || 0;

  // Fetch question template based on meeting type or template ID from state
  // Priority: customQuestions from state > template by ID > template by meeting_type > defaults
  const { data: questions = defaultQuestions } = useQuery({
    queryKey: ["meeting-questions", event?.meeting_type, templateIdFromState, customQuestionsFromState],
    queryFn: async () => {
      // First priority: use custom questions from navigation state
      if (customQuestionsFromState && customQuestionsFromState.length > 0) {
        return customQuestionsFromState;
      }
      
      // Second: try to use template ID from navigation state
      if (templateIdFromState) {
        const { data, error } = await supabase
          .from("meeting_question_templates")
          .select("*")
          .eq("id", templateIdFromState)
          .single();
        
        if (!error && data) {
          return (data as QuestionTemplate).questions;
        }
      }
      
      // Third: try to match by meeting type
      if (event?.meeting_type) {
        const { data, error } = await supabase
          .from("meeting_question_templates")
          .select("*")
          .eq("meeting_type", event.meeting_type)
          .single();
        
        if (!error && data) {
          return (data as QuestionTemplate).questions;
        }
      }
      
      return defaultQuestions;
    },
    enabled: !!event || !!templateIdFromState || !!customQuestionsFromState
  });

  const {
    isRecording,
    isProcessing,
    transcript,
    answeredQuestions,
    recordingDuration,
    startRecording,
    stopRecording,
    addSingleQuestionAnswer,
  } = useVoiceRecording({
    questions,
    initialTranscript,
    initialAnsweredQuestions,
    initialRecordingDuration,
  });

  // Set initial view state based on existing notes
  useEffect(() => {
    if (isLoadingNotes) return;
    
    // If notes exist with a transcript, go directly to results
    if (existingNotes?.transcript && existingNotes.transcript.trim().length > 0) {
      setViewState('results');
    } else {
      setViewState('recording');
    }
  }, [isLoadingNotes, existingNotes]);

  // Handle transition from processing to reveal, then auto-save
  useEffect(() => {
    if (isProcessing) {
      setViewState('processing-reveal');
    } else if (viewState === 'processing-reveal' && answeredQuestions.size > 0) {
      const timer = setTimeout(() => {
        setViewState('results');
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [isProcessing, answeredQuestions.size, viewState]);

  // Auto-save notes to database when recording completes (transcript available)
  useEffect(() => {
    const saveNotes = async () => {
      if (!user?.id || !eventId || !transcript || transcript.trim().length === 0) return;
      
      // Only save if we have new data to save
      const answeredArray = Array.from(answeredQuestions.entries()).map(([index, excerpt]) => ({
        index,
        excerpt,
        question: questions[index],
      }));

      try {
        const { error } = await supabase
          .from('meeting_notes')
          .upsert({
            user_id: user.id,
            event_id: eventId,
            meeting_event_id: eventId,
            transcript,
            answered_questions: answeredArray,
            recording_duration: recordingDuration,
            updated_at: new Date().toISOString(),
          }, {
            onConflict: 'user_id,event_id',
          });

        if (error) {
          console.error('Auto-save error:', error);
        } else {
          console.log('Meeting notes auto-saved');
        }
      } catch (err) {
        console.error('Failed to auto-save notes:', err);
      }
    };

    // Save when we transition to results view and have a transcript
    if (viewState === 'results' && transcript && transcript.trim().length > 0) {
      saveNotes();
    }
  }, [viewState, transcript, answeredQuestions, recordingDuration, user?.id, eventId, questions]);

  const handleSendNotes = useCallback(async (contactIds: string[]) => {
    if (!user || !eventId || !event) return;

    setIsSending(true);
    try {
      // Prepare Q&A data for email
      const questionsWithAnswers = questions.map((question, index) => ({
        question,
        answer: answeredQuestions.get(index) || "",
      }));

      // Prepare data for saving to database
      const answeredArray = Array.from(answeredQuestions.entries()).map(([index, excerpt]) => ({
        index,
        excerpt,
        question: questions[index],
      }));

      // Format meeting date
      const meetingDate = format(parseISO(event.scheduled_at), "MMMM d, yyyy 'at' h:mm a");

      // Get sender name from profile
      const { data: profile } = await supabase
        .from('profiles')
        .select('name')
        .eq('id', user.id)
        .single();
      
      const senderName = profile?.name || user.email || 'Team Member';

      // Send emails via edge function
      const { data: emailResult, error: emailError } = await supabase.functions.invoke(
        'send-meeting-notes',
        {
          body: {
            recipientIds: contactIds,
            donorName: event.donor_name || 'Unknown Donor',
            meetingType: event.meeting_type || event.title,
            meetingDate,
            questions: questionsWithAnswers,
            transcript,
            senderName,
          },
        }
      );

      if (emailError) {
        console.error('Email sending error:', emailError);
        throw new Error('Failed to send emails');
      }

      console.log('Email result:', emailResult);

      // Save to database
      const { error: dbError } = await supabase
        .from('meeting_notes')
        .upsert({
          user_id: user.id,
          event_id: eventId,
          meeting_event_id: eventId,
          transcript,
          answered_questions: answeredArray,
          recording_duration: recordingDuration,
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'user_id,event_id',
        });

      if (dbError) {
        console.error('Database save error:', dbError);
        // Don't throw - emails were sent successfully
        toast.warning('Notes sent but failed to save locally');
      }

      toast.success(`Notes sent to ${emailResult?.sent || contactIds.length} team member${contactIds.length === 1 ? '' : 's'}`);
      navigate('/ai-notes');
    } catch (error) {
      console.error('Failed to send notes:', error);
      toast.error('Failed to send notes');
    } finally {
      setIsSending(false);
    }
  }, [user, eventId, event, transcript, answeredQuestions, questions, recordingDuration, navigate]);

  // Handle recording for a single question
  const handleRecordQuestion = useCallback(async (index: number) => {
    if (recordingQuestionIndex === index) {
      setRecordingQuestionIndex(null);
      await addSingleQuestionAnswer(index);
    } else {
      setRecordingQuestionIndex(index);
    }
  }, [recordingQuestionIndex, addSingleQuestionAnswer]);

  const hasStartedRecording = transcript.length > 0 || answeredQuestions.size > 0;

  // Loading state - wait for both event and notes to load
  if (isLoadingEvent || isLoadingNotes || viewState === null) {
    return (
      <div className="px-4 py-6 max-w-3xl mx-auto flex items-center justify-center min-h-[50vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  
  if (!event) {
    return (
      <div className="px-4 py-6 max-w-3xl mx-auto">
        <Button variant="ghost" size="sm" onClick={() => navigate("/ai-notes")} className="mb-4 -ml-2">
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back
        </Button>
        <p className="text-muted-foreground">Meeting not found.</p>
      </div>
    );
  }

  const scheduledDate = parseISO(event.scheduled_at);
  const timeStr = format(scheduledDate, "MMM d, h:mm a");
  const durationStr = event.duration_minutes >= 60 
    ? `${(event.duration_minutes / 60).toFixed(event.duration_minutes % 60 === 0 ? 0 : 1)} hr`
    : `${event.duration_minutes} min`;

  // Render send view
  if (viewState === 'send') {
    return (
      <div className="px-4 py-6 md:px-6 max-w-3xl mx-auto pb-24">
        <Button variant="ghost" size="sm" onClick={() => setViewState('results')} className="-ml-2 mb-5">
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back
        </Button>
        
        <SendNotesView
          donorName={event.donor_name || "Unknown"}
          answeredCount={answeredQuestions.size}
          totalQuestions={questions.length}
          onSend={handleSendNotes}
          onBack={() => setViewState('results')}
          isSending={isSending}
        />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 md:px-6 max-w-3xl mx-auto space-y-5 pb-40">
      {/* Back Button */}
      <Button variant="ghost" size="sm" onClick={() => navigate("/ai-notes")} className="-ml-2">
        <ArrowLeft className="h-4 w-4 mr-1.5" />
        Back
      </Button>

      {/* Event Header - Compact for mobile */}
      <Card className="p-4">
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-primary/10 rounded-xl shrink-0">
              <User className="h-5 w-5 text-primary" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-foreground leading-tight">
                {event.donor_name || "Unknown Donor"}
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">{event.meeting_type || event.title}</p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              <span>{timeStr}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              <span>{durationStr}</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Processing reveal state */}
      {viewState === 'processing-reveal' && (
        <ProcessingReveal message="Analyzing your meeting notes..." />
      )}

      {/* Results view */}
      {viewState === 'results' && (
        <>
          {/* Results summary */}
          <div className="flex items-center justify-between text-sm p-3 bg-primary/5 rounded-xl border border-primary/20 animate-in fade-in slide-in-from-bottom-2 duration-500">
            <span className="text-foreground font-medium">Questions answered</span>
            <span className="font-semibold text-primary">
              {answeredQuestions.size} of {questions.length}
            </span>
          </div>

          {/* Questions Section */}
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 delay-150">
            <h2 className="text-base font-semibold text-foreground mb-4">Your Answers</h2>
            <ResultsList
              questions={questions}
              answeredQuestions={answeredQuestions}
              onRecordQuestion={handleRecordQuestion}
              isRecordingQuestion={recordingQuestionIndex}
            />
          </div>

          {/* Single question recording indicator */}
          {recordingQuestionIndex !== null && (
            <div className="fixed bottom-16 md:bottom-0 left-0 right-0 z-40">
              <div className="max-w-3xl mx-auto px-4 pb-4 md:pb-6">
                <div className="bg-destructive/95 backdrop-blur-lg rounded-2xl shadow-lg p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="relative flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
                      </span>
                      <span className="text-sm font-medium text-white">
                        Recording answer for question {recordingQuestionIndex + 1}...
                      </span>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleRecordQuestion(recordingQuestionIndex)}
                      className="rounded-full"
                    >
                      <Square className="h-3 w-3 mr-1.5 fill-current" />
                      Done
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Full Transcript */}
          {transcript && (
            <Collapsible open={isTranscriptOpen} onOpenChange={setIsTranscriptOpen}>
              <CollapsibleTrigger asChild>
                <Button variant="outline" size="sm" className="w-full justify-between h-10">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    <span className="text-sm">Full Transcript</span>
                  </div>
                  {isTranscriptOpen ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-2">
                <Card className="p-4 bg-muted/50">
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                    {transcript}
                  </p>
                </Card>
              </CollapsibleContent>
            </Collapsible>
          )}

          {/* Send button */}
          {recordingQuestionIndex === null && (
            <Button 
              onClick={() => setViewState('send')}
              className="w-full h-12 text-base font-medium"
            >
              <Send className="h-4 w-4 mr-2" />
              Send Meeting Notes
            </Button>
          )}
        </>
      )}

      {/* Recording view */}
      {viewState === 'recording' && !isRecording && !hasStartedRecording && (
        <div>
          <h2 className="text-base font-semibold text-foreground mb-4">Meeting Questions</h2>
          <QuestionCarousel
            questions={questions}
            answeredQuestions={answeredQuestions}
            showExcerpts={false}
          />
        </div>
      )}

      {/* During recording */}
      {isRecording && (
        <div>
          <h2 className="text-base font-semibold text-foreground mb-4">Meeting Questions</h2>
          <QuestionCarousel
            questions={questions}
            answeredQuestions={answeredQuestions}
            showExcerpts={false}
          />
        </div>
      )}

      {/* Recording Bar */}
      {(viewState === 'recording' || isRecording) && recordingQuestionIndex === null && (
        <RecordingBar
          isRecording={isRecording}
          isProcessing={isProcessing}
          duration={recordingDuration}
          answeredCount={answeredQuestions.size}
          totalQuestions={questions.length}
          onStartRecording={startRecording}
          onStopRecording={stopRecording}
        />
      )}
    </div>
  );
}
