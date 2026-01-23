import { useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Calendar, Clock, User, FileText, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RecordingBar } from "@/components/ai-notes/RecordingBar";
import { QuestionCard } from "@/components/ai-notes/QuestionCard";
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
  } = useVoiceRecording({
    questions,
  });

  // Save notes after processing is complete and we have results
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

  // Show results state (after processing is complete and we have data)
  const showResults = !isRecording && !isProcessing && answeredQuestions.size > 0;
  
  if (!event) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <Button variant="ghost" onClick={() => navigate("/ai-notes")} className="mb-4">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Events
        </Button>
        <p className="text-muted-foreground">Event not found.</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6 pb-28">
      {/* Back Button */}
      <Button variant="ghost" onClick={() => navigate("/ai-notes")} className="mb-2">
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to Events
      </Button>

      {/* Event Header */}
      <Card className="p-6">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-3 bg-primary/10 rounded-lg">
              <User className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-foreground">{event.donorName}</h1>
              <p className="text-muted-foreground">{event.meetingType}</p>
            </div>
          </div>
          <div className="flex items-center gap-6 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              <span>{event.time}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              <span>{event.duration}</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Results summary when processing complete */}
      {showResults && (
        <div className="flex items-center justify-between text-sm p-3 bg-primary/5 rounded-lg border border-primary/20">
          <span className="text-foreground font-medium">Questions answered</span>
          <span className="font-semibold text-primary">
            {answeredQuestions.size} of {questions.length}
          </span>
        </div>
      )}

      {/* Questions Section */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Meeting Questions</h2>
        <div className="space-y-3">
          {questions.map((question, index) => (
            <QuestionCard
              key={index}
              question={question}
              index={index}
              isAnswered={showResults && answeredQuestions.has(index)}
              excerpt={showResults ? answeredQuestions.get(index) : undefined}
            />
          ))}
        </div>
      </div>

      {/* Full Transcript (only show after results) */}
      {showResults && transcript && (
        <Collapsible open={isTranscriptOpen} onOpenChange={setIsTranscriptOpen}>
          <CollapsibleTrigger asChild>
            <Button variant="outline" className="w-full justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4" />
                <span>Full Transcript</span>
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
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                {transcript}
              </p>
            </Card>
          </CollapsibleContent>
        </Collapsible>
      )}

      {/* Save button when results are ready */}
      {showResults && (
        <Button 
          onClick={handleSaveNotes} 
          disabled={isSaving}
          className="w-full"
          size="lg"
        >
          {isSaving ? 'Saving...' : 'Save Meeting Notes'}
        </Button>
      )}

      {/* Recording Bar - only show when not in results state */}
      {!showResults && (
        <RecordingBar
          isRecording={isRecording}
          isProcessing={isProcessing}
          duration={recordingDuration}
          onStartRecording={startRecording}
          onStopRecording={stopRecording}
        />
      )}
    </div>
  );
}