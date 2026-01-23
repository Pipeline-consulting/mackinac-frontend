import { useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Calendar, Clock, User, FileText, ChevronDown, ChevronUp, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RecordingBar } from "@/components/ai-notes/RecordingBar";
import { QuestionCarousel } from "@/components/ai-notes/QuestionCarousel";
import { ResultsList } from "@/components/ai-notes/ResultsList";
import { useVoiceRecording } from "@/hooks/useVoiceRecording";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

interface CalendarEvent {
  id: string;
  title: string;
  time: string;
  duration: string;
  donorName: string;
  meetingType: string;
}

const mockEvents: Record<string, CalendarEvent> = {
  "2": { 
    id: "2", 
    title: "Call: James & Patricia Miller - Capital Campaign Update", 
    time: "2:00 PM", 
    duration: "30 min",
    donorName: "James & Patricia Miller",
    meetingType: "Capital Campaign Update"
  },
  "3": { 
    id: "3", 
    title: "Lunch: Dr. Robert Thompson - Endowed Chair Proposal", 
    time: "12:00 PM", 
    duration: "1.5 hr",
    donorName: "Dr. Robert Thompson",
    meetingType: "Endowed Chair Proposal"
  },
  "6": { 
    id: "6", 
    title: "Thank You Call - Michael O'Brien (Scholarship Gift)", 
    time: "Jan 20, 11:00 AM", 
    duration: "20 min",
    donorName: "Michael O'Brien",
    meetingType: "Stewardship"
  },
};

const meetingQuestions: Record<string, string[]> = {
  "Capital Campaign Update": [
    "What was the donor's reaction to the campaign progress and timeline?",
    "Did they express interest in increasing their current commitment?",
    "What naming opportunities or recognition did we discuss?",
    "Are there family members or colleagues they'd like to involve?",
    "What concerns or questions did they raise about the project?",
    "What is the best time for a follow-up conversation or site visit?",
  ],
  "Endowed Chair Proposal": [
    "How did the donor respond to the endowed chair concept?",
    "What academic areas or departments interest them most?",
    "Did we discuss the minimum funding level required?",
    "What legacy or naming considerations are important to them?",
    "Are they interested in meeting the potential chair holder?",
    "What is their timeline for making a decision?",
  ],
  "Stewardship": [
    "How did the donor feel about the impact of their previous gift?",
    "Did they express satisfaction with our communication and recognition?",
    "Are there specific outcomes or stories we should share with them?",
    "Did they mention any changes in their philanthropic interests?",
    "Is there an opportunity to deepen their engagement?",
    "What follow-up materials or reports should we send?",
  ],
  "default": [
    "What were the donor's primary interests discussed in this meeting?",
    "What is their current capacity and inclination to give?",
    "What personal connections or motivations drive their philanthropy?",
    "Are there specific programs or initiatives that excite them?",
    "What are the agreed-upon next steps?",
    "When should we schedule the next touchpoint?",
  ],
};

export default function EventDetailPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isTranscriptOpen, setIsTranscriptOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [recordingQuestionIndex, setRecordingQuestionIndex] = useState<number | null>(null);
  
  const event = eventId ? mockEvents[eventId] : null;
  const questions = event ? (meetingQuestions[event.meetingType] || meetingQuestions["default"]) : [];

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
  });

  const handleSaveNotes = useCallback(async () => {
    if (!user || !eventId || !transcript || answeredQuestions.size === 0) return;

    setIsSaving(true);
    try {
      const answeredArray = Array.from(answeredQuestions.entries()).map(([index, excerpt]) => ({
        index,
        excerpt,
        question: questions[index],
      }));

      const { error } = await supabase
        .from('meeting_notes')
        .upsert({
          user_id: user.id,
          event_id: eventId,
          transcript,
          answered_questions: answeredArray,
          recording_duration: recordingDuration,
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'user_id,event_id',
        });

      if (error) throw error;
      toast.success('Notes saved successfully');
    } catch (error) {
      console.error('Failed to save notes:', error);
      toast.error('Failed to save notes');
    } finally {
      setIsSaving(false);
    }
  }, [user, eventId, transcript, answeredQuestions, questions, recordingDuration]);

  // Handle recording for a single question
  const handleRecordQuestion = useCallback(async (index: number) => {
    if (recordingQuestionIndex === index) {
      // Stop recording for this question
      setRecordingQuestionIndex(null);
      await addSingleQuestionAnswer(index);
    } else {
      // Start recording for this question
      setRecordingQuestionIndex(index);
    }
  }, [recordingQuestionIndex, addSingleQuestionAnswer]);

  const showResults = !isRecording && !isProcessing && (answeredQuestions.size > 0 || recordingQuestionIndex !== null);
  const hasStartedRecording = transcript.length > 0 || answeredQuestions.size > 0;
  
  if (!event) {
    return (
      <div className="px-4 py-6 max-w-3xl mx-auto">
        <Button variant="ghost" size="sm" onClick={() => navigate("/ai-notes")} className="mb-4 -ml-2">
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back
        </Button>
        <p className="text-muted-foreground">Event not found.</p>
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
                {event.donorName}
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">{event.meetingType}</p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              <span>{event.time}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              <span>{event.duration}</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Results summary when we have answers */}
      {hasStartedRecording && !isRecording && !isProcessing && (
        <div className="flex items-center justify-between text-sm p-3 bg-primary/5 rounded-xl border border-primary/20">
          <span className="text-foreground font-medium">Questions answered</span>
          <span className="font-semibold text-primary">
            {answeredQuestions.size} of {questions.length}
          </span>
        </div>
      )}

      {/* Questions Section */}
      <div>
        <h2 className="text-base font-semibold text-foreground mb-4">
          {showResults ? "Your Answers" : "Meeting Questions"}
        </h2>
        
        {/* Show carousel during initial recording, list view after */}
        {!hasStartedRecording || isRecording ? (
          <QuestionCarousel
            questions={questions}
            answeredQuestions={answeredQuestions}
            showExcerpts={false}
          />
        ) : (
          <ResultsList
            questions={questions}
            answeredQuestions={answeredQuestions}
            onRecordQuestion={handleRecordQuestion}
            isRecordingQuestion={recordingQuestionIndex}
          />
        )}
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

      {/* Full Transcript (only show after results) */}
      {hasStartedRecording && !isRecording && !isProcessing && transcript && (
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

      {/* Save button when results are ready */}
      {hasStartedRecording && !isRecording && !isProcessing && recordingQuestionIndex === null && (
        <Button 
          onClick={handleSaveNotes} 
          disabled={isSaving || answeredQuestions.size === 0}
          className="w-full h-12 text-base font-medium"
        >
          {isSaving ? 'Saving...' : 'Save Meeting Notes'}
        </Button>
      )}

      {/* Recording Bar - Only show when not in results and not recording single question */}
      {!hasStartedRecording && recordingQuestionIndex === null && (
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

      {/* Show recording bar during main recording */}
      {isRecording && (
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

      {/* Processing indicator */}
      {isProcessing && (
        <RecordingBar
          isRecording={false}
          isProcessing={true}
          duration={0}
          onStartRecording={startRecording}
          onStopRecording={stopRecording}
        />
      )}
    </div>
  );
}
