import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Plus, Trash2, GripVertical, Star, Pencil, X } from "lucide-react";
import { toast } from "sonner";

interface QuestionTemplate {
  id: string;
  meeting_type: string;
  questions: string[];
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export function QuestionsTab() {
  const [templates, setTemplates] = useState<QuestionTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<QuestionTemplate | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state for create/edit
  const [formMeetingType, setFormMeetingType] = useState("");
  const [formQuestions, setFormQuestions] = useState<string[]>([""]);
  const [formIsDefault, setFormIsDefault] = useState(false);

  useEffect(() => {
    fetchTemplates();
  }, []);

  async function fetchTemplates() {
    setLoading(true);
    const { data, error } = await supabase
      .from('meeting_question_templates')
      .select('*')
      .order('meeting_type');

    if (error) {
      console.error('Error fetching templates:', error);
      toast.error('Failed to load question templates');
    } else {
      // Parse questions JSON
      const parsedTemplates = data?.map(t => ({
        ...t,
        questions: Array.isArray(t.questions) ? t.questions : JSON.parse(t.questions as string)
      })) || [];
      setTemplates(parsedTemplates);
    }
    setLoading(false);
  }

  function resetForm() {
    setFormMeetingType("");
    setFormQuestions([""]);
    setFormIsDefault(false);
    setEditingTemplate(null);
  }

  function openEditDialog(template: QuestionTemplate) {
    setEditingTemplate(template);
    setFormMeetingType(template.meeting_type);
    setFormQuestions([...template.questions]);
    setFormIsDefault(template.is_default);
  }

  function addQuestion() {
    setFormQuestions([...formQuestions, ""]);
  }

  function removeQuestion(index: number) {
    if (formQuestions.length > 1) {
      setFormQuestions(formQuestions.filter((_, i) => i !== index));
    }
  }

  function updateQuestion(index: number, value: string) {
    const updated = [...formQuestions];
    updated[index] = value;
    setFormQuestions(updated);
  }

  async function handleSave() {
    if (!formMeetingType.trim()) {
      toast.error('Meeting type is required');
      return;
    }

    const filteredQuestions = formQuestions.filter(q => q.trim());
    if (filteredQuestions.length === 0) {
      toast.error('At least one question is required');
      return;
    }

    setSaving(true);

    try {
      // If setting as default, unset other defaults first
      if (formIsDefault) {
        await supabase
          .from('meeting_question_templates')
          .update({ is_default: false })
          .eq('is_default', true);
      }

      if (editingTemplate) {
        // Update existing
        const { error } = await supabase
          .from('meeting_question_templates')
          .update({
            meeting_type: formMeetingType,
            questions: filteredQuestions,
            is_default: formIsDefault
          })
          .eq('id', editingTemplate.id);

        if (error) throw error;
        toast.success('Template updated successfully');
      } else {
        // Create new
        const { error } = await supabase
          .from('meeting_question_templates')
          .insert({
            meeting_type: formMeetingType,
            questions: filteredQuestions,
            is_default: formIsDefault
          });

        if (error) throw error;
        toast.success('Template created successfully');
      }

      resetForm();
      setIsCreateDialogOpen(false);
      fetchTemplates();
    } catch (error: any) {
      console.error('Error saving template:', error);
      toast.error(error.message || 'Failed to save template');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Are you sure you want to delete this template?')) return;

    const { error } = await supabase
      .from('meeting_question_templates')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting template:', error);
      toast.error('Failed to delete template');
    } else {
      toast.success('Template deleted');
      fetchTemplates();
    }
  }

  async function setAsDefault(id: string) {
    // Unset all defaults first
    await supabase
      .from('meeting_question_templates')
      .update({ is_default: false })
      .eq('is_default', true);

    // Set new default
    const { error } = await supabase
      .from('meeting_question_templates')
      .update({ is_default: true })
      .eq('id', id);

    if (error) {
      toast.error('Failed to set as default');
    } else {
      toast.success('Default template updated');
      fetchTemplates();
    }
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
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Question Templates</h2>
          <p className="text-sm text-muted-foreground">
            Configure question sets for different meeting types
          </p>
        </div>
        <Dialog open={isCreateDialogOpen || !!editingTemplate} onOpenChange={(open) => {
          if (!open) {
            setIsCreateDialogOpen(false);
            resetForm();
          } else {
            setIsCreateDialogOpen(true);
          }
        }}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Add Template
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingTemplate ? 'Edit Template' : 'Create Question Template'}
              </DialogTitle>
              <DialogDescription>
                Define questions that will be asked during this type of meeting.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="meeting-type">Meeting Type</Label>
                <Input
                  id="meeting-type"
                  placeholder="e.g., Capital Campaign Update"
                  value={formMeetingType}
                  onChange={(e) => setFormMeetingType(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>Questions</Label>
                <div className="space-y-2">
                  {formQuestions.map((question, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <GripVertical className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                      <Input
                        placeholder={`Question ${index + 1}`}
                        value={question}
                        onChange={(e) => updateQuestion(index, e.target.value)}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeQuestion(index)}
                        disabled={formQuestions.length === 1}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addQuestion}
                >
                  <Plus className="h-4 w-4 mr-1" />
                  Add Question
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="is-default"
                  checked={formIsDefault}
                  onChange={(e) => setFormIsDefault(e.target.checked)}
                  className="rounded border-gray-300"
                />
                <Label htmlFor="is-default" className="text-sm font-normal">
                  Set as default template (used when no specific template matches)
                </Label>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => {
                setIsCreateDialogOpen(false);
                resetForm();
              }}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {editingTemplate ? 'Save Changes' : 'Create Template'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {templates.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No question templates yet. Create your first template to get started.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map(template => (
            <Card key={template.id} className={template.is_default ? 'border-primary' : ''}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-lg flex items-center gap-2">
                      {template.meeting_type}
                      {template.is_default && (
                        <Badge variant="secondary" className="ml-2">
                          <Star className="h-3 w-3 mr-1" />
                          Default
                        </Badge>
                      )}
                    </CardTitle>
                    <CardDescription>
                      {template.questions.length} question{template.questions.length !== 1 ? 's' : ''}
                    </CardDescription>
                  </div>
                  <div className="flex gap-1">
                    {!template.is_default && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setAsDefault(template.id)}
                        title="Set as default"
                      >
                        <Star className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEditDialog(template)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(template.id)}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <ol className="list-decimal list-inside space-y-1 text-sm text-muted-foreground">
                  {template.questions.map((question, index) => (
                    <li key={index}>{question}</li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
