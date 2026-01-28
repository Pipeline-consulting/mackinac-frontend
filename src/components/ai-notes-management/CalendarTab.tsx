import { useState, useEffect, useMemo } from "react";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Users, Clock, FileText } from "lucide-react";
import { format, isSameDay } from "date-fns";

interface MeetingEvent {
  id: string;
  user_id: string;
  title: string;
  donor_name: string | null;
  meeting_type: string | null;
  scheduled_at: string;
  duration_minutes: number;
  status: string;
  user_name?: string | null;
  user_email?: string | null;
  has_notes?: boolean;
}

interface Profile {
  id: string;
  name: string | null;
  email: string | null;
}

export function CalendarTab() {
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [events, setEvents] = useState<MeetingEvent[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [userFilter, setUserFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      
      // Fetch all events
      const { data: eventsData, error: eventsError } = await supabase
        .from('meeting_events')
        .select('*')
        .order('scheduled_at', { ascending: true });

      if (eventsError) {
        console.error('Error fetching events:', eventsError);
        setLoading(false);
        return;
      }

      // Fetch all profiles for filter dropdown and joining
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('id, name, email')
        .order('name');

      if (!profilesError && profilesData) {
        setProfiles(profilesData);
      }

      // Create profiles lookup
      const profilesMap = new Map(profilesData?.map(p => [p.id, p]) || []);

      // Check which events have notes
      const eventIds = eventsData?.map(e => e.id) || [];
      const { data: notesData } = await supabase
        .from('meeting_notes')
        .select('meeting_event_id')
        .in('meeting_event_id', eventIds);

      const eventsWithData = eventsData?.map(event => {
        const profile = profilesMap.get(event.user_id);
        return {
          ...event,
          user_name: profile?.name || null,
          user_email: profile?.email || null,
          has_notes: notesData?.some(n => n.meeting_event_id === event.id) || false
        };
      }) || [];

      setEvents(eventsWithData);
      setLoading(false);
    }

    fetchData();
  }, []);

  // Filter events based on selected filters
  const filteredEvents = useMemo(() => {
    return events.filter(event => {
      const matchesUser = userFilter === "all" || event.user_id === userFilter;
      const matchesStatus = statusFilter === "all" || event.status === statusFilter;
      return matchesUser && matchesStatus;
    });
  }, [events, userFilter, statusFilter]);

  // Events for the selected date
  const selectedDateEvents = useMemo(() => {
    if (!selectedDate) return [];
    return filteredEvents.filter(event => 
      isSameDay(new Date(event.scheduled_at), selectedDate)
    );
  }, [filteredEvents, selectedDate]);

  // Dates that have events (for calendar highlighting)
  const eventDates = useMemo(() => {
    return filteredEvents.map(event => new Date(event.scheduled_at));
  }, [filteredEvents]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
        return <Badge className="bg-emerald-500 hover:bg-emerald-600">Completed</Badge>;
      case 'cancelled':
        return <Badge variant="destructive">Cancelled</Badge>;
      default:
        return <Badge variant="secondary">Scheduled</Badge>;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Calendar Section */}
      <Card className="lg:col-span-1">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Meeting Calendar
          </CardTitle>
          <CardDescription>
            Click a date to view meetings
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={setSelectedDate}
            modifiers={{
              hasEvent: eventDates
            }}
            modifiersStyles={{
              hasEvent: { 
                fontWeight: 'bold',
                backgroundColor: 'hsl(var(--primary) / 0.1)',
                borderRadius: '50%'
              }
            }}
            className="rounded-md border"
          />

          {/* Filters */}
          <div className="mt-4 space-y-3">
            <div>
              <label className="text-sm font-medium mb-1 block">Filter by User</label>
              <Select value={userFilter} onValueChange={setUserFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All users" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Users</SelectItem>
                  {profiles.map(profile => (
                    <SelectItem key={profile.id} value={profile.id}>
                      {profile.name || profile.email || 'Unknown'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <label className="text-sm font-medium mb-1 block">Filter by Status</label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Events List Section */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>
            {selectedDate 
              ? `Meetings on ${format(selectedDate, 'MMMM d, yyyy')}`
              : 'Select a Date'
            }
          </CardTitle>
          <CardDescription>
            {selectedDateEvents.length} meeting{selectedDateEvents.length !== 1 ? 's' : ''} found
          </CardDescription>
        </CardHeader>
        <CardContent>
          {selectedDateEvents.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No meetings scheduled for this date
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Meeting</TableHead>
                  <TableHead>Donor</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {selectedDateEvents.map(event => (
                  <TableRow key={event.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3 text-muted-foreground" />
                        {format(new Date(event.scheduled_at), 'h:mm a')}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {event.duration_minutes} min
                      </span>
                    </TableCell>
                    <TableCell>
                      {event.user_name || event.user_email || 'Unknown'}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{event.title}</div>
                      {event.meeting_type && (
                        <span className="text-xs text-muted-foreground">
                          {event.meeting_type}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{event.donor_name || '—'}</TableCell>
                    <TableCell>{getStatusBadge(event.status)}</TableCell>
                    <TableCell>
                      {event.has_notes ? (
                        <FileText className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
