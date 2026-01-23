import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Calendar, Clock, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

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
  
  const event = eventId ? mockEvents[eventId] : null;
  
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

  const questions = meetingQuestions[event.meetingType] || meetingQuestions["default"];

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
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

      {/* Questions Section */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Meeting Questions</h2>
        <div className="space-y-3">
          {questions.map((question, index) => (
            <Card key={index} className="p-4">
              <p className="text-foreground">{question}</p>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
