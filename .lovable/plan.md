
# Meeting Notes Email Implementation

## Overview
Create a new email template for sending meeting notes (with answered questions and transcript) to selected team members, then integrate it with the existing SendNotesView component to actually send the emails.

## Components to Create/Modify

### 1. New Email Template: `MeetingNotesEmail`
**Files:**
- `src/emails/templates/MeetingNotesEmail.tsx` (frontend preview)
- `supabase/functions/_shared/MeetingNotesEmail.tsx` (edge function version)

**Template Design:**
- Header with Mackinac Center branding (consistent with other emails)
- Meeting details section: donor name, meeting type, date/time
- Questions & Answers section: each question with its corresponding answer/excerpt
- Full Transcript section: collapsible or full display of the transcript
- Footer with sender info (who sent the notes)

**Props:**
```typescript
interface MeetingNotesEmailProps {
  recipientName: string;
  senderName: string;
  donorName: string;
  meetingType: string;
  meetingDate: string;
  questions: Array<{ question: string; answer: string }>;
  transcript: string;
}
```

### 2. New Edge Function: `send-meeting-notes`
**File:** `supabase/functions/send-meeting-notes/index.ts`

**Functionality:**
- Accept array of recipient IDs, meeting data, Q&A pairs, and transcript
- Fetch recipient emails from profiles table
- Render the MeetingNotesEmail template for each recipient
- Send via Resend API
- Return success/failure status

**Request payload:**
```typescript
interface SendMeetingNotesRequest {
  recipientIds: string[];
  donorName: string;
  meetingType: string;
  meetingDate: string;
  questions: Array<{ question: string; answer: string }>;
  transcript: string;
  senderName: string;
}
```

### 3. Update SendNotesView Component
**File:** `src/components/ai-notes/SendNotesView.tsx`

**Changes:**
- Update `onSend` prop interface to include meeting details
- Pass all required data (questions, answers, transcript) to the edge function call

### 4. Update EventDetailPage
**File:** `src/pages/EventDetailPage.tsx`

**Changes:**
- Modify `handleSendNotes` to:
  1. Prepare the questions/answers data in the correct format
  2. Call the `send-meeting-notes` edge function with all data
  3. Handle success (save to database + navigate) and error states

### 5. Register Template in Email Preview
**File:** `src/components/EmailTemplatePreview.tsx`

**Changes:**
- Import and add MeetingNotesEmail to the emailTemplates array
- Include sample props for preview

---

## Technical Details

### Email Template Structure (HTML)
```text
+----------------------------------+
|  [Mackinac Center Logo]          |
+----------------------------------+
|  Meeting Notes                   |
|  from [Sender Name]              |
+----------------------------------+
|  Donor: [Donor Name]             |
|  Meeting: [Meeting Type]         |
|  Date: [Meeting Date]            |
+----------------------------------+
|  QUESTIONS & ANSWERS             |
|  --------------------------------|
|  Q1: [Question text]             |
|  A: [Answer excerpt]             |
|  --------------------------------|
|  Q2: [Question text]             |
|  A: [Answer excerpt]             |
|  ... (repeat for each)           |
+----------------------------------+
|  FULL TRANSCRIPT                 |
|  [Transcript text...]            |
+----------------------------------+
|  Footer / Copyright              |
+----------------------------------+
```

### Edge Function Flow
1. Validate request payload
2. Create Supabase client with service role key
3. Fetch recipient profile data (name, email) for all recipientIds
4. Loop through recipients and send personalized emails
5. Return consolidated result

### SendNotesView Data Flow
```text
EventDetailPage
  |
  |-- questions[] (from template/custom)
  |-- answeredQuestions (Map<index, excerpt>)
  |-- transcript (string)
  |-- event (donor_name, meeting_type, scheduled_at)
  |
  v
SendNotesView
  |
  |-- selectedContacts (user IDs)
  |-- onSend() triggers...
  |
  v
Edge Function: send-meeting-notes
  |
  |-- Fetches recipient emails
  |-- Renders MeetingNotesEmail
  |-- Sends via Resend
```

### Update to supabase/config.toml
Add the new function configuration:
```toml
[functions.send-meeting-notes]
verify_jwt = false
```

---

## Implementation Order
1. Create `MeetingNotesEmail` template (both versions)
2. Create `send-meeting-notes` edge function
3. Update config.toml for the new function
4. Update `SendNotesView` props and interface
5. Update `EventDetailPage` to call the edge function
6. Add template to EmailTemplatePreview for admin visibility
