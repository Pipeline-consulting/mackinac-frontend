import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Info } from "lucide-react";
import { WelcomeEmail } from "@/emails/templates/WelcomeEmail";
import { PasswordResetEmail } from "@/emails/templates/PasswordResetEmail";
import { ContactConfirmationEmail } from "@/emails/templates/ContactConfirmationEmail";
import { ContactNotificationEmail } from "@/emails/templates/ContactNotificationEmail";
import { InviteEmail } from "@/emails/templates/InviteEmail";
import { MeetingNotesEmail } from "@/emails/templates/MeetingNotesEmail";
import { renderEmailToHtml, EmailTemplate } from "@/emails/emailRenderer";

const emailTemplates: EmailTemplate[] = [
  {
    id: "welcome",
    name: "Welcome Email",
    description: "Sent to new users when they sign up",
    component: WelcomeEmail,
    sampleProps: {
      name: "John Doe",
      email: "john.doe@example.com",
    },
  },
  {
    id: "password-reset",
    name: "Password Reset",
    description: "Sent when a user requests a password reset",
    component: PasswordResetEmail,
    sampleProps: {
      email: "john.doe@example.com",
      resetLink: "https://example.com/reset-password?token=abc123",
    },
  },
  {
    id: "invite",
    name: "Team Invitation",
    description: "Sent when inviting new team members",
    component: InviteEmail,
    sampleProps: {
      name: "Jane Smith",
      email: "jane.smith@example.com",
      inviteLink: "https://research.mackinac.org/auth?token=xyz789&type=invite",
    },
  },
  {
    id: "contact-confirmation",
    name: "Contact Confirmation",
    description: "Confirmation sent to users who submit the contact form",
    component: ContactConfirmationEmail,
    sampleProps: {
      name: "John Doe",
      email: "john.doe@example.com",
    },
  },
  {
    id: "contact-notification",
    name: "Contact Notification",
    description: "Notification sent to admin when contact form is submitted",
    component: ContactNotificationEmail,
    sampleProps: {
      name: "John Doe",
      email: "john.doe@example.com",
      subject: "General Inquiry",
      message: "I have a question about your services...",
    },
  },
  {
    id: "meeting-notes",
    name: "Meeting Notes",
    description: "Sent to team members with meeting notes, Q&A, and transcript",
    component: MeetingNotesEmail,
    sampleProps: {
      recipientName: "Jane Smith",
      senderName: "John Doe",
      donorName: "Robert Johnson",
      meetingType: "Capital Campaign",
      meetingDate: "January 30, 2025 at 2:00 PM",
      questions: [
        { question: "What were the donor's primary interests discussed?", answer: "The donor expressed strong interest in education reform and workforce development programs." },
        { question: "What is their current capacity and inclination to give?", answer: "They mentioned a potential gift range of $50,000-$100,000 for the right initiative." },
        { question: "What are the agreed-upon next steps?", answer: "Schedule a facility tour and follow up with impact report from last year's programs." },
      ],
      transcript: "This is a sample transcript of the meeting conversation. The donor discussed their family's history of philanthropy and their desire to make a meaningful impact in the community...",
    },
  },
];

export function EmailTemplatePreview() {
  const [selectedTemplateId, setSelectedTemplateId] = useState(emailTemplates[0].id);
  
  const selectedTemplate = emailTemplates.find(t => t.id === selectedTemplateId) || emailTemplates[0];
  const renderedHtml = renderEmailToHtml(selectedTemplate.component, selectedTemplate.sampleProps);

  return (
    <div className="space-y-6">
      <Alert>
        <Info className="h-4 w-4" />
        <AlertDescription>
          These are visual previews of emails sent by Supabase edge functions. To edit these templates, 
          describe your desired changes to Lovable in the chat (e.g., "change the welcome email header to navy blue").
        </AlertDescription>
      </Alert>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Left Panel - Email Preview */}
        <div className="lg:col-span-3">
          <Card>
            <CardHeader>
              <CardTitle>Email Preview</CardTitle>
              <CardDescription>
                This is how the email will appear to recipients
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="bg-mine-shaft-100 p-8 rounded-lg">
                <div 
                  className="bg-white shadow-lg mx-auto"
                  style={{ maxWidth: '600px' }}
                  dangerouslySetInnerHTML={{ __html: renderedHtml }}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Panel - Template Selector & Info */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Select Template</CardTitle>
              <CardDescription>
                Choose an email template to preview
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {emailTemplates.map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="pt-4 border-t">
                <h4 className="font-medium text-sm mb-2">Description</h4>
                <p className="text-sm text-muted-foreground">{selectedTemplate.description}</p>
              </div>

              <div className="pt-4 border-t">
                <h4 className="font-medium text-sm mb-2">Sample Data</h4>
                <div className="bg-mine-shaft-50 p-3 rounded text-xs font-mono">
                  <pre>{JSON.stringify(selectedTemplate.sampleProps, null, 2)}</pre>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">How to Edit</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Templates are synced with Supabase edge functions. Changes made to templates 
                will automatically apply to emails sent by the system.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
