import { useNewUI } from "@/hooks/useNewUI";
import { useState, useEffect } from "react";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { Plus, Play, Edit, Trash2, Save, Search, X } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { toast } from "../../hooks/use-toast";
import { api } from "../../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Label } from "../ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "../ui/alert-dialog";
import { QATest, PromptTemplate, QAQuestion, ExecuteQATestsRequest, SystemAgent } from "../../types/index";
import { formatLocalDateTime, parseUTCDate } from "../../utils/dateUtils";
import { env } from "@/lib/env";

interface ChatAgentDetailProps {
  agent: SystemAgent;
}

export function ChatAgentDetail({ agent }: ChatAgentDetailProps) {
  const { enabled: newUI } = useNewUI();
  const { user } = useAuth();
  const availableChatModels = (env.VITE_CHAT_MODELS || "openai/gpt-5.4")
    .split(",")
    .map((model: string) => model.trim())
    .filter((model: string) => model.length > 0);
  const defaultTemplateModel = availableChatModels[0] || "openai/gpt-5.4";

  // Q&A Testing State
  const [qaQuestions, setQaQuestions] = useState<QAQuestion[]>([]);
  const [qaTests, setQaTests] = useState<QATest[]>([]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [newExpectedAnswer, setNewExpectedAnswer] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Template State
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [activeTemplate, setActiveTemplate] = useState<PromptTemplate | null>(null);
  const [editableTemplateName, setEditableTemplateName] = useState('');
  const [editableTemplateDescription, setEditableTemplateDescription] = useState('');
  const [editableInstructions, setEditableInstructions] = useState('');
  const [editableTemplateModel, setEditableTemplateModel] = useState(defaultTemplateModel);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [activeTab, setActiveTab] = useState('instructions');

  const defaultSystemPrompt = `You are a helpful AI assistant designed to provide general assistance and conversation.

Key capabilities:
- Answer questions on a wide variety of topics
- Provide explanations and clarifications
- Help with problem-solving and decision-making

Guidelines:
- Be concise but thorough in your responses
- Ask clarifying questions when needed
- Admit when you don't know something`;

  const highlightText = (text: string, query: string) => {
    if (!query.trim()) return text;
    const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, index) =>
      regex.test(part) ? <span key={index} className="bg-yellow-200 px-1 rounded">{part}</span> : part
    );
  };

  const isTemplateDirty = (
    template: PromptTemplate | null,
    name: string,
    description: string,
    instructions: string,
    model: string
  ) => {
    if (!template) return name.trim().length > 0 || instructions.trim().length > 0;
    return (
      name !== template.name ||
      description !== template.description ||
      instructions !== template.instructions ||
      model !== (template.model || defaultTemplateModel)
    );
  };

  useEffect(() => { loadTemplates(); }, []);

  const loadTemplates = async (preferredTemplateId?: string) => {
    try {
      setIsLoading(true);
      const response = await api.getPromptTemplates();
      setTemplates(response.templates);
      const preferred = response.templates.find((t: PromptTemplate) => t.id === preferredTemplateId);
      const active = response.templates.find((t: PromptTemplate) => t.is_active);
      const next = preferred || active || response.templates[0] || null;
      setActiveTemplate(next);
      if (next) {
        setEditableTemplateName(next.name);
        setEditableTemplateDescription(next.description);
        setEditableInstructions(next.instructions);
        setEditableTemplateModel(next.model || defaultTemplateModel);
        await loadQAResultsForTemplate(next.id);
      } else {
        setEditableTemplateName('');
        setEditableTemplateDescription('');
        setEditableInstructions(defaultSystemPrompt);
        setEditableTemplateModel(defaultTemplateModel);
        await loadQAQuestions();
      }
      setHasUnsavedChanges(false);
    } catch (error) {
      console.error('Error loading templates:', error);
      toast({ title: "Error", description: "Failed to load prompt templates", variant: "destructive" });
      setEditableInstructions(defaultSystemPrompt);
    } finally {
      setIsLoading(false);
    }
  };

  const loadQAQuestions = async () => {
    try {
      const response = await api.getQAQuestions();
      setQaQuestions(response.questions);
      const tests: QATest[] = response.questions.map((q: QAQuestion) => ({
        id: q.id, question: q.question, actualAnswer: '', expectedAnswer: q.expected_answer, status: 'pending' as const
      }));
      setQaTests(tests);
    } catch (error) {
      console.error('Error loading Q&A questions:', error);
      toast({ title: "Error", description: "Failed to load Q&A questions", variant: "destructive" });
    }
  };

  const loadQAResultsForTemplate = async (templateId: string) => {
    try {
      const questionsResponse = await api.getQAQuestions();
      setQaQuestions(questionsResponse.questions);
      const templateResponse = await api.getPromptTemplateWithResults(templateId);
      const tests: QATest[] = questionsResponse.questions.map((q: QAQuestion) => {
        const existingResult = templateResponse.test_results.find((r: { question_id: string }) => r.question_id === q.id);
        if (existingResult) {
          const expectedLower = q.expected_answer.toLowerCase();
          const actualLower = existingResult.actual_response.toLowerCase();
          const status = actualLower.includes(expectedLower) ||
            expectedLower.split(' ').some((word: string) => word.length > 3 && actualLower.includes(word))
            ? 'matching' : 'different';
          return {
            id: q.id, question: q.question, actualAnswer: existingResult.actual_response,
            expectedAnswer: q.expected_answer, status: status as 'matching' | 'different',
            lastUpdated: parseUTCDate(existingResult.timestamp), versionUsed: 1,
            systemPromptVersion: templateResponse.name
          };
        }
        return { id: q.id, question: q.question, actualAnswer: '', expectedAnswer: q.expected_answer, status: 'pending' as const };
      });
      setQaTests(tests);
    } catch (error) {
      console.error('Error loading Q&A results:', error);
      await loadQAQuestions();
    }
  };

  const handleSelectTemplate = (templateId: string) => {
    if (templateId === '__new__') {
      setActiveTemplate(null);
      setIsCreatingNew(true);
      setEditableTemplateName('');
      setEditableTemplateDescription('');
      setEditableInstructions('');
      setEditableTemplateModel(defaultTemplateModel);
      setHasUnsavedChanges(false);
      return;
    }
    const template = templates.find(t => t.id === templateId);
    if (!template) return;
    setActiveTemplate(template);
    setIsCreatingNew(false);
    setEditableTemplateName(template.name);
    setEditableTemplateDescription(template.description);
    setEditableInstructions(template.instructions);
    setEditableTemplateModel(template.model || defaultTemplateModel);
    setHasUnsavedChanges(false);
    loadQAResultsForTemplate(template.id);
  };

  const handleTemplateNameChange = (value: string) => {
    setEditableTemplateName(value);
    setHasUnsavedChanges(
      isTemplateDirty(
        isCreatingNew ? null : activeTemplate,
        value,
        editableTemplateDescription,
        editableInstructions,
        editableTemplateModel
      )
    );
  };

  const handleTemplateDescriptionChange = (value: string) => {
    setEditableTemplateDescription(value);
    setHasUnsavedChanges(
      isTemplateDirty(
        isCreatingNew ? null : activeTemplate,
        editableTemplateName,
        value,
        editableInstructions,
        editableTemplateModel
      )
    );
  };

  const handleInstructionsChange = (value: string) => {
    setEditableInstructions(value);
    setHasUnsavedChanges(
      isTemplateDirty(
        isCreatingNew ? null : activeTemplate,
        editableTemplateName,
        editableTemplateDescription,
        value,
        editableTemplateModel
      )
    );
  };

  const handleTemplateModelChange = (value: string) => {
    setEditableTemplateModel(value);
    setHasUnsavedChanges(
      isTemplateDirty(
        isCreatingNew ? null : activeTemplate,
        editableTemplateName,
        editableTemplateDescription,
        editableInstructions,
        value
      )
    );
  };

  const handleSaveTemplate = async () => {
    if (!hasUnsavedChanges) return;
    if (!editableTemplateName.trim() || !editableInstructions.trim()) {
      toast({ title: "Validation Error", description: "Please fill in all required fields", variant: "destructive" });
      return;
    }
    try {
      if (isCreatingNew) {
        const newTemplate = await api.createPromptTemplate({
          name: editableTemplateName.trim(),
          description: editableTemplateDescription.trim() || `Template created on ${formatLocalDateTime(new Date().toISOString())}`,
          instructions: editableInstructions.trim(),
          model: editableTemplateModel,
          created_by: user!.id,
        });
        await loadTemplates(newTemplate.id);
        setIsCreatingNew(false);
        toast({ title: "Success", description: `Template "${editableTemplateName.trim()}" created successfully` });
      } else if (activeTemplate) {
        await api.updatePromptTemplate(activeTemplate.id, {
          name: editableTemplateName.trim(),
          description: editableTemplateDescription.trim(),
          instructions: editableInstructions.trim(),
          model: editableTemplateModel,
        });
        await loadTemplates(activeTemplate.id);
        toast({ title: "Success", description: `Template "${editableTemplateName.trim()}" updated successfully` });
      }
    } catch (error) {
      console.error('Error saving template:', error);
      toast({ title: "Error", description: "Failed to save template", variant: "destructive" });
    }
  };

  const handleCancelChanges = () => {
    if (isCreatingNew) {
      setIsCreatingNew(false);
      const fallback = templates[0] || null;
      setActiveTemplate(fallback);
      if (fallback) {
        setEditableTemplateName(fallback.name);
        setEditableTemplateDescription(fallback.description);
        setEditableInstructions(fallback.instructions);
        setEditableTemplateModel(fallback.model || defaultTemplateModel);
      } else {
        setEditableTemplateName('');
        setEditableTemplateDescription('');
        setEditableInstructions(defaultSystemPrompt);
        setEditableTemplateModel(defaultTemplateModel);
      }
    } else if (activeTemplate) {
      setEditableTemplateName(activeTemplate.name);
      setEditableTemplateDescription(activeTemplate.description);
      setEditableInstructions(activeTemplate.instructions);
      setEditableTemplateModel(activeTemplate.model || defaultTemplateModel);
    }
    setHasUnsavedChanges(false);
  };

  const handleDeleteActiveTemplate = async () => {
    if (!activeTemplate) return;
    try {
      await api.deletePromptTemplate(activeTemplate.id);
      await loadTemplates();
      toast({ title: "Template Deleted", description: `"${activeTemplate.name}" has been deleted` });
    } catch (error) {
      console.error('Error deleting template:', error);
      toast({ title: "Error", description: "Failed to delete template", variant: "destructive" });
    }
  };

  const handleActivateTemplate = async (templateId: string) => {
    try {
      await api.activatePromptTemplate(templateId);
      await loadTemplates(templateId);
      toast({ title: "Template Activated", description: "Default template updated" });
    } catch (error) {
      console.error('Error activating template:', error);
      toast({ title: "Error", description: "Failed to activate template", variant: "destructive" });
    }
  };

  // Q&A handlers
  const updateAllAnswers = async () => {
    if (!user?.id || qaQuestions.length === 0) return;
    setIsUpdating(true);
    try {
      const executeData: ExecuteQATestsRequest = {
        source_id: "68c1939a77ac17aa078792a3",
        question_ids: qaQuestions.map(q => q.id)
      };
      const response = await api.executeQATests(executeData);
      if (response?.test_results) {
        setQaTests(prev => prev.map(qa => {
          const result = response.test_results.find((r: { question_id: string }) => r.question_id === qa.id);
          if (result) {
            const expectedLower = qa.expectedAnswer.toLowerCase();
            const actualLower = result.actual_response.toLowerCase();
            const status = actualLower.includes(expectedLower) ||
              expectedLower.split(' ').some((word: string) => word.length > 3 && actualLower.includes(word))
              ? 'matching' : 'different';
            return {
              ...qa, actualAnswer: result.actual_response, status: status as 'matching' | 'different',
              lastUpdated: parseUTCDate(result.timestamp), versionUsed: activeTemplate ? 1 : 0,
              systemPromptVersion: response.template_name || 'Default'
            };
          }
          return qa;
        }));
        toast({ title: "Success", description: `${response.executed_questions} of ${response.total_questions} tests executed.` });
      }
    } catch (error) {
      console.error('Error executing Q&A tests:', error);
      toast({ title: "Error", description: "Failed to execute Q&A tests", variant: "destructive" });
    } finally {
      setIsUpdating(false);
    }
  };

  const addNewQuestion = async () => {
    if (!newQuestion.trim() || !newExpectedAnswer.trim() || !user?.id) return;
    try {
      if (editingId) {
        await api.updateQAQuestion(editingId, { question: newQuestion.trim(), expected_answer: newExpectedAnswer.trim() });
        toast({ title: "Success", description: "Question updated successfully" });
      } else {
        await api.createQAQuestion({ question: newQuestion.trim(), expected_answer: newExpectedAnswer.trim(), category: '', difficulty: '', created_by: user.id });
        toast({ title: "Success", description: "New question added successfully" });
      }
      await loadQAQuestions();
      setNewQuestion(''); setNewExpectedAnswer(''); setEditingId(null); setIsDialogOpen(false);
    } catch (error) {
      console.error('Error saving question:', error);
      toast({ title: "Error", description: "Failed to save question", variant: "destructive" });
    }
  };

  const editQuestion = (qa: QATest) => {
    setNewQuestion(qa.question);
    setNewExpectedAnswer(qa.expectedAnswer);
    setEditingId(qa.id);
    setIsDialogOpen(true);
  };

  const handleDialogClose = () => {
    setIsDialogOpen(false);
    setNewQuestion(''); setNewExpectedAnswer(''); setEditingId(null);
  };

  const deleteQuestion = async (id: string) => {
    try {
      await api.deleteQAQuestion(id);
      await loadQAQuestions();
      toast({ title: "Success", description: "Question deleted successfully" });
    } catch (error) {
      console.error('Error deleting question:', error);
      toast({ title: "Error", description: "Failed to delete question", variant: "destructive" });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="animate-spin h-8 w-8 border-2 border-current border-t-transparent rounded-full" />
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div className="shrink-0">
        <div className="flex items-center justify-between py-3">
          <Select value={isCreatingNew ? '__new__' : (activeTemplate?.id || '')} onValueChange={handleSelectTemplate}>
            <SelectTrigger className="w-auto max-w-xs bg-muted/70 hover:bg-muted border border-border shadow-none text-lg font-semibold px-3 focus:ring-0 focus-visible:ring-0 transition-colors">
              <SelectValue placeholder="Select a template..." />
            </SelectTrigger>
            <SelectContent className="w-[560px]">
              <SelectItem value="__new__" className="text-blue-600 underline">New template...</SelectItem>
              {templates.map(t => (
                <SelectItem key={t.id} value={t.id} className="group py-2">
                  <div className="flex items-center justify-between gap-3 w-full">
                    <span className="whitespace-normal break-words leading-snug">{t.name}</span>
                    {t.is_active ? (
                      <span className="ml-auto shrink-0 text-xs font-medium text-shakespeare-600">Default</span>
                    ) : (
                      <button
                        type="button"
                        className="ml-auto shrink-0 text-xs font-medium text-muted-foreground opacity-0 pointer-events-none transition-opacity group-hover:opacity-100 group-hover:pointer-events-auto group-data-[highlighted]:opacity-100 group-data-[highlighted]:pointer-events-auto hover:text-shakespeare-600 hover:underline"
                        onPointerDown={e => {
                          e.preventDefault();
                          e.stopPropagation();
                          void handleActivateTemplate(t.id);
                        }}
                      >
                        Set Default
                      </button>
                    )}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {activeTemplate && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete template?</AlertDialogTitle>
                  <AlertDialogDescription>"{activeTemplate.name}" will be permanently deleted. This cannot be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDeleteActiveTemplate} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
        <TabsList className="w-full justify-start rounded-none bg-transparent p-0 h-auto border-b border-border -mx-6 px-6 w-[calc(100%+3rem)] shrink-0">
          <TabsTrigger value="instructions" className="rounded-none border-b-2 border-transparent data-[state=active]:border-shakespeare-500 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground px-3 pb-2 pt-1">Instructions</TabsTrigger>
          <TabsTrigger value="qa" className="rounded-none border-b-2 border-transparent data-[state=active]:border-shakespeare-500 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground px-3 pb-2 pt-1">Q&A Testing</TabsTrigger>
        </TabsList>

        {/* Instructions Tab */}
        <TabsContent value="instructions" className="flex-1 overflow-y-auto min-h-0 mt-0">
          {activeTemplate || isCreatingNew ? (
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="template-model">Model</Label>
                <Select value={editableTemplateModel} onValueChange={handleTemplateModelChange}>
                  <SelectTrigger id="template-model">
                    <SelectValue placeholder="Select model" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableChatModels.map((modelName) => (
                      <SelectItem key={modelName} value={modelName}>
                        {modelName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="template-name">Template Name *</Label>
                <Input id="template-name" value={editableTemplateName} onChange={e => handleTemplateNameChange(e.target.value)} placeholder="e.g., Customer Service Agent v2" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="template-description">Description</Label>
                <Input id="template-description" value={editableTemplateDescription} onChange={e => handleTemplateDescriptionChange(e.target.value)} placeholder="Brief description" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="template-instructions">Instructions *</Label>
                <Textarea id="template-instructions" value={editableInstructions} onChange={e => handleInstructionsChange(e.target.value)} className="h-[400px] shrink-0 resize-y font-mono text-sm" placeholder="Enter your system prompt..." />
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              <p className="font-medium">No templates yet</p>
              <p className="text-sm mt-1">Select "New template..." from the dropdown to get started.</p>
            </div>
          )}
        </TabsContent>

        {/* Q&A Testing Tab */}
        <TabsContent value="qa" className="flex-1 overflow-y-auto min-h-0 mt-0">
          <div className="flex items-center justify-between gap-2 py-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search questions..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-9 pr-9" />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="flex gap-2">
              {qaTests.some(t => t.actualAnswer && t.lastUpdated) && <Badge variant="outline" className="text-xs">Cached Results</Badge>}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button onClick={updateAllAnswers} disabled={isUpdating || qaQuestions.length === 0} variant="outline" size="icon">
                    {isUpdating ? <div className="animate-spin h-4 w-4 border border-current border-t-transparent rounded-full" /> : <Play className="h-4 w-4" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent><p>{qaTests.some(t => t.actualAnswer && t.lastUpdated) ? 'Re-Execute All Tests' : 'Execute All Tests'}</p></TooltipContent>
              </Tooltip>
              <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                  <Tooltip>
                    <TooltipTrigger asChild><Button size="icon"><Plus className="h-4 w-4" /></Button></TooltipTrigger>
                    <TooltipContent><p>Add Question</p></TooltipContent>
                  </Tooltip>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{editingId ? 'Edit Test Question' : 'Add New Test Question'}</DialogTitle>
                    <DialogDescription>{editingId ? 'Update the question and its expected answer.' : 'Create a new question with its expected answer.'}</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="question">Question</Label>
                      <Textarea id="question" value={newQuestion} onChange={e => setNewQuestion(e.target.value)} placeholder="Enter your test question..." className="mt-1" />
                    </div>
                    <div>
                      <Label htmlFor="expected">Expected Answer</Label>
                      <Textarea id="expected" value={newExpectedAnswer} onChange={e => setNewExpectedAnswer(e.target.value)} placeholder="Enter the expected answer..." className="mt-1" />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={handleDialogClose}>Cancel</Button>
                    <Button onClick={addNewQuestion} disabled={!newQuestion.trim() || !newExpectedAnswer.trim()}>{editingId ? 'Update' : 'Add'} Question</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          <div className="space-y-4 pb-4">
            {qaTests.filter(qa => qa.question.toLowerCase().includes(searchQuery.toLowerCase()) || qa.expectedAnswer.toLowerCase().includes(searchQuery.toLowerCase()))
              .map(qa => (
                <Card key={qa.id} className="border">
                  <CardHeader className="pb-3">
                    <div className="flex justify-between items-start">
                      <CardTitle className="text-base font-bold flex-1">Q. {highlightText(qa.question, searchQuery)}</CardTitle>
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="ghost" onClick={() => editQuestion(qa)}><Edit className="h-3 w-3" /></Button>
                        <Button size="sm" variant="ghost" onClick={() => deleteQuestion(qa.id)}><Trash2 className="h-3 w-3" /></Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div>
                      <Label className="text-xs text-muted-foreground">Actual Answer</Label>
                      <div className="mt-1 p-2 bg-muted/30 rounded text-xs">
                        {isUpdating ? (
                          <div className="flex items-center gap-2">
                            <div className="animate-spin h-3 w-3 border border-current border-t-transparent rounded-full" />Updating...
                          </div>
                        ) : qa.actualAnswer || "Not tested yet"}
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Expected Answer</Label>
                      <div className="mt-1 p-2 bg-muted/30 rounded text-xs">{highlightText(qa.expectedAnswer, searchQuery)}</div>
                    </div>
                    <div className="flex justify-between items-center text-xs text-muted-foreground">
                      {qa.lastUpdated && <span>Last updated: {formatLocalDateTime(qa.lastUpdated)}</span>}
                      {qa.systemPromptVersion && (
                        <span className={newUI ? "rounded-full bg-primary/10 px-2 py-1 text-xs text-primary" : "px-2 py-1 bg-shakespeare-100 text-shakespeare-700 rounded-full text-xs"}>{qa.systemPromptVersion}</span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Save bar */}
      <div className="shrink-0 border-t border-border bg-background -mx-6 px-6 py-2 flex items-center justify-end gap-2">
        {hasUnsavedChanges && (
          <Button variant="outline" onClick={handleCancelChanges}>Cancel</Button>
        )}
        <Button onClick={handleSaveTemplate} disabled={!hasUnsavedChanges} variant={hasUnsavedChanges ? "default" : "secondary"} className={!hasUnsavedChanges ? "opacity-60" : ""}>
          <Save className="h-4 w-4 mr-2" />{hasUnsavedChanges ? "Save" : "No changes"}
        </Button>
      </div>
    </div>
  );
}
