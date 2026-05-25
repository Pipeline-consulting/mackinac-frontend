import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Search, Eye, Clock, MessageSquare, FileText } from "lucide-react";
import { format } from "date-fns";

interface MeetingNote {
  id: string;
  user_id: string;
  event_id: string;
  transcript: string | null;
  answered_questions: Array<{
    question: string;
    answer: string;
    timestamp?: number;
  }>;
  recording_duration: number;
  created_at: string;
  updated_at: string;
  meeting_event_id: string | null;
  user_name?: string | null;
  user_email?: string | null;
  event_title?: string | null;
  donor_name?: string | null;
  meeting_type?: string | null;
}

interface Profile {
  id: string;
  name: string | null;
  email: string | null;
}

interface MeetingEvent {
  id: string;
  title: string;
  donor_name: string | null;
  meeting_type: string | null;
}

export function NotesReviewTab() {
  const [notes, setNotes] = useState<MeetingNote[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [userFilter, setUserFilter] = useState<string>("all");
  const [selectedNote, setSelectedNote] = useState<MeetingNote | null>(null);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);

      // Fetch all meeting notes
      const { data: notesData, error: notesError } = await supabase
        .from('meeting_notes')
        .select('*')
        .order('created_at', { ascending: false });

      if (notesError) {
        console.error('Error fetching notes:', notesError);
        setLoading(false);
        return;
      }

      // Fetch all profiles
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, name, email')
        .order('name');

      if (profilesData) {
        setProfiles(profilesData);
      }

      // Create profiles lookup
      const profilesMap = new Map(profilesData?.map(p => [p.id, p]) || []);

      // Fetch related meeting events
      const eventIds = notesData?.map(n => n.meeting_event_id).filter(Boolean) || [];
      const { data: eventsData } = await supabase
        .from('meeting_events')
        .select('id, title, donor_name, meeting_type')
        .in('id', eventIds);

      const eventsMap = new Map(eventsData?.map(e => [e.id, e]) || []);

      // Parse and enrich notes
      const parsedNotes = notesData?.map(note => {
        const profile = profilesMap.get(note.user_id);
        const event = note.meeting_event_id ? eventsMap.get(note.meeting_event_id) : null;
        return {
          ...note,
          answered_questions: Array.isArray(note.answered_questions) 
            ? note.answered_questions 
            : JSON.parse(note.answered_questions as string || '[]'),
          user_name: profile?.name || null,
          user_email: profile?.email || null,
          event_title: event?.title || null,
          donor_name: event?.donor_name || null,
          meeting_type: event?.meeting_type || null
        };
      }) || [];

      setNotes(parsedNotes);
      setLoading(false);
    }

    fetchData();
  }, []);

  // Filter notes based on search and user filter
  const filteredNotes = useMemo(() => {
    return notes.filter(note => {
      const matchesUser = userFilter === "all" || note.user_id === userFilter;
      const matchesSearch = searchTerm === "" || 
        note.transcript?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        note.answered_questions.some(q => 
          q.question.toLowerCase().includes(searchTerm.toLowerCase()) ||
          q.answer.toLowerCase().includes(searchTerm.toLowerCase())
        ) ||
        note.event_title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        note.donor_name?.toLowerCase().includes(searchTerm.toLowerCase());
      
      return matchesUser && matchesSearch;
    });
  }, [notes, userFilter, searchTerm]);

  function formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Search & Filter</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search notes, transcripts, or questions..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={userFilter} onValueChange={setUserFilter}>
              <SelectTrigger className="w-full sm:w-[200px]">
                <SelectValue placeholder="Filter by user" />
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
        </CardContent>
      </Card>

      {/* Notes Table */}
      <Card>
        <CardHeader>
          <CardTitle>Meeting Notes</CardTitle>
          <CardDescription>
            {filteredNotes.length} note{filteredNotes.length !== 1 ? 's' : ''} found
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredNotes.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No meeting notes found
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Meeting</TableHead>
                  <TableHead>Questions</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredNotes.map(note => (
                  <TableRow key={note.id}>
                    <TableCell>
                      <div className="font-medium">
                        {format(new Date(note.created_at), 'MMM d, yyyy')}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {format(new Date(note.created_at), 'h:mm a')}
                      </div>
                    </TableCell>
                    <TableCell>
                      {note.user_name || note.user_email || 'Unknown'}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">
                        {note.event_title || note.event_id}
                      </div>
                      {note.donor_name && (
                        <div className="text-xs text-muted-foreground">
                          {note.donor_name}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        <MessageSquare className="h-3 w-3 mr-1" />
                        {note.answered_questions.length}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {formatDuration(note.recording_duration || 0)}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedNote(note)}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        View
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Note Detail Dialog */}
      <Dialog open={!!selectedNote} onOpenChange={(open) => !open && setSelectedNote(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Meeting Notes
            </DialogTitle>
            <DialogDescription>
              {selectedNote && (
                <>
                  Recorded on {format(new Date(selectedNote.created_at), 'MMMM d, yyyy')} at{' '}
                  {format(new Date(selectedNote.created_at), 'h:mm a')}
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {selectedNote && (
            <ScrollArea className="max-h-[60vh] pr-4">
              <div className="space-y-6">
                {/* Meeting Info */}
                <div className="space-y-2">
                  <h4 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Meeting Information
                  </h4>
                  <div className="grid grid-cols-2 gap-4 p-4 bg-muted/50 rounded-lg">
                    <div>
                      <span className="text-sm text-muted-foreground">User</span>
                      <p className="font-medium">
                        {selectedNote.user_name || selectedNote.user_email || 'Unknown'}
                      </p>
                    </div>
                    <div>
                      <span className="text-sm text-muted-foreground">Duration</span>
                      <p className="font-medium">
                        {formatDuration(selectedNote.recording_duration || 0)}
                      </p>
                    </div>
                    {selectedNote.event_title && (
                      <div>
                        <span className="text-sm text-muted-foreground">Meeting</span>
                        <p className="font-medium">{selectedNote.event_title}</p>
                      </div>
                    )}
                    {selectedNote.donor_name && (
                      <div>
                        <span className="text-sm text-muted-foreground">Donor</span>
                        <p className="font-medium">{selectedNote.donor_name}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Answered Questions */}
                {selectedNote.answered_questions.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                      Questions & Answers ({selectedNote.answered_questions.length})
                    </h4>
                    <div className="space-y-4">
                      {selectedNote.answered_questions.map((qa, index) => (
                        <div key={index} className="p-4 border rounded-lg">
                          <p className="font-medium text-sm mb-2">{qa.question}</p>
                          <p className="text-sm text-muted-foreground">{qa.answer}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Full Transcript */}
                {selectedNote.transcript && (
                  <div className="space-y-2">
                    <h4 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                      Full Transcript
                    </h4>
                    <div className="p-4 bg-muted/50 rounded-lg">
                      <p className="text-sm whitespace-pre-wrap">{selectedNote.transcript}</p>
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
