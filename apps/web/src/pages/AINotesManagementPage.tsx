import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CalendarTab } from "@/components/ai-notes-management/CalendarTab";
import { QuestionsTab } from "@/components/ai-notes-management/QuestionsTab";
import { NotesReviewTab } from "@/components/ai-notes-management/NotesReviewTab";
import { Calendar, MessageSquare, FileText } from "lucide-react";

export default function AINotesManagementPage() {
  const [activeTab, setActiveTab] = useState("calendar");

  return (
    <div className="container mx-auto py-6 px-4 max-w-7xl">
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">AI Notes Management</h1>
        <p className="text-muted-foreground mt-1">
          Manage meetings, question templates, and review recorded notes across your organization
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3 mb-6">
          <TabsTrigger value="calendar" className="flex items-center gap-2">
            <Calendar className="h-4 w-4" />
            Calendar
          </TabsTrigger>
          <TabsTrigger value="questions" className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4" />
            Questions
          </TabsTrigger>
          <TabsTrigger value="notes" className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Notes Review
          </TabsTrigger>
        </TabsList>

        <TabsContent value="calendar">
          <CalendarTab />
        </TabsContent>

        <TabsContent value="questions">
          <QuestionsTab />
        </TabsContent>

        <TabsContent value="notes">
          <NotesReviewTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
