
# Skip to Results View for Already-Recorded Meetings

## Overview
When navigating to a meeting that already has a recorded transcript, the user should be taken directly to the results view (showing questions, answers, and transcript) instead of the recording view. This avoids confusion and prevents users from accidentally re-recording over existing notes.

## Current Behavior
- `EventDetailPage` always starts with `viewState = 'recording'`
- Users see the recording interface even if they've already completed the recording
- No existing notes data is loaded from the database on page load

## Proposed Changes

### File: `src/pages/EventDetailPage.tsx`

**1. Add a query to fetch existing meeting notes:**
```typescript
const { data: existingNotes, isLoading: isLoadingNotes } = useQuery({
  queryKey: ["meeting-notes", eventId, user?.id],
  queryFn: async () => {
    if (!eventId || !user?.id) return null;
    
    const { data, error } = await supabase
      .from("meeting_notes")
      .select("transcript, answered_questions, recording_duration")
      .eq("meeting_event_id", eventId)
      .eq("user_id", user.id)
      .single();
    
    if (error && error.code !== 'PGRST116') throw error; // PGRST116 = not found
    return data;
  },
  enabled: !!eventId && !!user?.id
});
```

**2. Initialize state from existing notes:**
Add a `useEffect` that runs after notes are loaded to:
- Set the transcript from `existingNotes.transcript`
- Populate the `answeredQuestions` Map from `existingNotes.answered_questions`
- Set `recordingDuration` from `existingNotes.recording_duration`
- Switch `viewState` to `'results'` if transcript exists

**3. Update the `useVoiceRecording` hook usage:**
The hook may need to accept initial values for `transcript` and `answeredQuestions`, or we manage these separately in the page component.

**4. Update loading state:**
Combine `isLoadingEvent` and `isLoadingNotes` to show the loader until both are complete.

## Data Flow

```text
User clicks on meeting card
        |
        v
EventDetailPage loads
        |
        +--> Fetch meeting event
        +--> Fetch existing meeting_notes
        |
        v
Notes exist?
    |
    +-- YES --> Pre-populate transcript & answeredQuestions
    |           Set viewState = 'results'
    |           Show Q&A and transcript
    |
    +-- NO --> viewState = 'recording'
               Show recording interface
```

## Technical Details

The `answered_questions` field in the database is stored as JSONB with this structure:
```typescript
interface AnsweredQuestion {
  index: number;
  excerpt: string;
  question: string;
}
```

This needs to be converted back into a `Map<number, string>` (mapping index to excerpt) to match the current component state.

## Edge Cases
- If notes exist but transcript is empty, still show recording view
- If user navigates directly via URL (no state), check database for existing notes
- Combine loading states to prevent flashing between views
