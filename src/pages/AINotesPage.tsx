import { useNavigate } from "react-router-dom";
import { Calendar, StickyNote } from "lucide-react";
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
      className="p-4 hover:bg-muted/50 transition-colors cursor-pointer"
      onClick={handleClick}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-primary/10 rounded-lg">
            <Calendar className="h-4 w-4 text-primary" />
          </div>
          <div>
            <h3 className="font-medium text-foreground">{event.title}</h3>
            <p className="text-sm text-muted-foreground">{event.time} · {event.duration}</p>
          </div>
        </div>
        {event.hasNotes ? (
          <div className="flex items-center gap-1.5 text-primary">
            <StickyNote className="h-4 w-4" />
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-muted-foreground/40">
            <StickyNote className="h-4 w-4" />
          </div>
        )}
      </div>
    </Card>
  );
}

export default function AINotesPage() {
  return (
    <div className="p-6 max-w-3xl mx-auto space-y-8">
      {/* Today's Events */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <h2 className="text-lg font-semibold text-foreground">Today</h2>
          <Badge variant="secondary" className="text-xs">
            {todaysEvents.length} events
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
        <div className="flex items-center gap-2 mb-4">
          <h2 className="text-lg font-semibold text-muted-foreground">Past Events</h2>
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
