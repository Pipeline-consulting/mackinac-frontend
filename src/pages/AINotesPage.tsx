import { useNavigate } from "react-router-dom";
import { Calendar, StickyNote, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface CalendarEvent {
  id: string;
  title: string;
  time: string;
  duration: string;
  hasNotes: boolean;
}

const todaysEvents: CalendarEvent[] = [
  { id: "1", title: "Coffee with Margaret Chen - Annual Fund Discussion", time: "10:00 AM", duration: "1 hr", hasNotes: true },
  { id: "2", title: "Call: James & Patricia Miller - Capital Campaign Update", time: "2:00 PM", duration: "30 min", hasNotes: false },
  { id: "3", title: "Lunch: Dr. Robert Thompson - Endowed Chair Proposal", time: "12:00 PM", duration: "1.5 hr", hasNotes: false },
];

const pastEvents: CalendarEvent[] = [
  { id: "4", title: "Estate Planning Conversation - The Williams Family", time: "Yesterday, 10:00 AM", duration: "1 hr", hasNotes: true },
  { id: "5", title: "Site Visit: David & Susan Park - New Building Naming", time: "Yesterday, 2:00 PM", duration: "2 hr", hasNotes: true },
  { id: "6", title: "Thank You Call - Michael O'Brien (Scholarship Gift)", time: "Jan 20, 11:00 AM", duration: "20 min", hasNotes: false },
  { id: "7", title: "Cultivation Dinner: The Anderson Foundation", time: "Jan 18, 6:30 PM", duration: "2.5 hr", hasNotes: true },
  { id: "8", title: "Stewardship Meeting - Helen Matthews", time: "Jan 15, 3:00 PM", duration: "45 min", hasNotes: true },
];

function EventCard({ event }: { event: CalendarEvent }) {
  const navigate = useNavigate();

  const handleClick = () => {
    if (!event.hasNotes) {
      navigate(`/ai-notes/${event.id}`);
    }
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
            {event.time} · {event.duration}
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

export default function AINotesPage() {
  return (
    <div className="px-4 py-6 md:px-6 max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">Meeting Notes</h1>
        <p className="text-sm text-muted-foreground">Record and transcribe your donor meetings</p>
      </header>

      {/* Today's Events */}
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

      {/* Past Events */}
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
    </div>
  );
}
