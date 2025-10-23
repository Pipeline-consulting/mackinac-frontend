import { useState, useEffect } from "react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Plus, Play, Edit, Trash2, Save, Search, X, ArrowLeft } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { toast } from "../hooks/use-toast";
import { api } from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Label } from "../components/ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip";
import { Alert, AlertDescription } from "../components/ui/alert";
import { RegulationTabs } from "../components/RegulationTabs";
import { Badge } from "../components/ui/badge";
import { Input } from "../components/ui/input";
import { Checkbox } from "../components/ui/checkbox";
import { QATest, PromptTemplate, QAQuestion, ExecuteQATestsRequest } from "../types/index";
import { formatLocalDate, formatLocalDateTime, parseUTCDate } from "../utils/dateUtils";


export default function ChatAgentDetailsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  // Q&A Testing State
  const [qaQuestions, setQaQuestions] = useState<QAQuestion[]>([]);
  const [qaTests, setQaTests] = useState<QATest[]>([]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [newExpectedAnswer, setNewExpectedAnswer] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Text highlighting function
  const highlightText = (text: string, query: string) => {
    if (!query.trim()) return text;
    
    const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    
    return parts.map((part, index) => 
      regex.test(part) ? (
        <span key={index} className="bg-yellow-200 px-1 rounded">
          {part}
        </span>
      ) : (
        part
      )
    );
  };

  // Prompt Templates State
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [activeTemplate, setActiveTemplate] = useState<PromptTemplate | null>(null);
  const [editableSystemPrompt, setEditableSystemPrompt] = useState('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // New Template Modal State
  const [isNewTemplateModalOpen, setIsNewTemplateModalOpen] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateDescription, setNewTemplateDescription] = useState('');
  const [newTemplateInstructions, setNewTemplateInstructions] = useState('');
  const [activateImmediately, setActivateImmediately] = useState(true);

  // Edit Template Modal State
  const [isEditTemplateModalOpen, setIsEditTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<PromptTemplate | null>(null);
  const [editTemplateName, setEditTemplateName] = useState('');
  const [editTemplateDescription, setEditTemplateDescription] = useState('');
  const [editTemplateInstructions, setEditTemplateInstructions] = useState('');

  const defaultSystemPrompt = `You are a helpful AI assistant designed to provide general assistance and conversation. You are knowledgeable, friendly, and aim to be as helpful as possible to users.

Key capabilities:
- Answer questions on a wide variety of topics
- Provide explanations and clarifications
- Help with problem-solving and decision-making
- Engage in thoughtful conversation
- Offer suggestions and recommendations

Guidelines:
- Be concise but thorough in your responses
- Ask clarifying questions when needed
- Admit when you don't know something
- Be respectful and professional at all times
- Focus on being genuinely helpful to the user`;

  // Initialize component
  useEffect(() => {
    loadTemplates();
  }, []);

  const loadTemplates = async () => {
    try {
      setIsLoading(true);
      const response = await api.getPromptTemplates();
      setTemplates(response.templates);
      
      const active = response.templates.find(t => t.is_active);
      if (active) {
        setActiveTemplate(active);
        setEditableSystemPrompt(active.instructions);
        // Load cached results for the active template
        await loadQAResultsForTemplate(active.id);
      } else if (response.templates.length > 0) {
        // If no active template, use the first one
        setActiveTemplate(response.templates[0]);
        setEditableSystemPrompt(response.templates[0].instructions);
        await loadQAResultsForTemplate(response.templates[0].id);
      } else {
        setEditableSystemPrompt(defaultSystemPrompt);
        await loadQAQuestions(); // Fallback to just questions
      }
      
      setHasUnsavedChanges(false);
    } catch (error) {
      console.error('Error loading templates:', error);
      toast({
        title: "Error",
        description: "Failed to load prompt templates",
        variant: "destructive",
      });
      setEditableSystemPrompt(defaultSystemPrompt);
    } finally {
      setIsLoading(false);
    }
  };

  const loadQAQuestions = async () => {
    try {
      const response = await api.getQAQuestions();
      setQaQuestions(response.questions);
      
      // Convert Q&A questions to test format
      const tests: QATest[] = response.questions.map(q => ({
        id: q.id,
        question: q.question,
        actualAnswer: '',
        expectedAnswer: q.expected_answer,
        status: 'pending' as const
      }));
      setQaTests(tests);
    } catch (error) {
      console.error('Error loading Q&A questions:', error);
      toast({
        title: "Error",
        description: "Failed to load Q&A questions",
        variant: "destructive",
      });
    }
  };

  const loadQAResultsForTemplate = async (templateId: string) => {
    try {
      // First, get all Q&A questions
      const questionsResponse = await api.getQAQuestions();
      setQaQuestions(questionsResponse.questions);
      
      // Then try to get the template-specific results
      const templateResponse = await api.getPromptTemplateWithResults(templateId);
      
      // Convert Q&A questions to test format and merge with existing results
      const tests: QATest[] = questionsResponse.questions.map(q => {
        const existingResult = templateResponse.test_results.find(r => r.question_id === q.id);
        
        if (existingResult) {
          // Simple matching logic for cached results
          const expectedLower = q.expected_answer.toLowerCase();
          const actualLower = existingResult.actual_response.toLowerCase();
          const status = actualLower.includes(expectedLower) || 
                        expectedLower.split(' ').some(word => word.length > 3 && actualLower.includes(word))
                        ? 'matching' : 'different';
          
          return {
            id: q.id,
            question: q.question,
            actualAnswer: existingResult.actual_response,
            expectedAnswer: q.expected_answer,
            status: status as 'matching' | 'different',
            lastUpdated: parseUTCDate(existingResult.timestamp),
            versionUsed: 1,
            systemPromptVersion: templateResponse.name
          };
        }
        
        return {
          id: q.id,
          question: q.question,
          actualAnswer: '',
          expectedAnswer: q.expected_answer,
          status: 'pending' as const
        };
      });
      
      setQaTests(tests);
    } catch (error) {
      console.error('Error loading Q&A results for template:', error);
      // Fallback to loading just questions if template results fail
      await loadQAQuestions();
    }
  };

  const handleSystemPromptChange = (value: string) => {
    setEditableSystemPrompt(value);
    setHasUnsavedChanges(value !== getCurrentSystemPrompt());
  };

  const getCurrentSystemPrompt = () => {
    return activeTemplate ? activeTemplate.instructions : defaultSystemPrompt;
  };

  const handleSaveSystemPrompt = async () => {
    if (!hasUnsavedChanges || !activeTemplate) return;

    try {
      const templateData = {
        name: activeTemplate.name,
        description: activeTemplate.description,
        instructions: editableSystemPrompt
      };

      const updatedTemplate = await api.updatePromptTemplate(activeTemplate.id, templateData);
      await loadTemplates(); // Reload templates to get latest state
      setActiveTemplate(updatedTemplate);
      setHasUnsavedChanges(false);
      
      toast({
        title: "Success",
        description: `Template "${activeTemplate.name}" updated successfully`,
      });
    } catch (error) {
      console.error('Error updating template:', error);
      toast({
        title: "Error",
        description: "Failed to update template",
        variant: "destructive",
      });
    }
  };

  const handleCancelChanges = () => {
    setEditableSystemPrompt(getCurrentSystemPrompt());
    setHasUnsavedChanges(false);
  };

  const handleActivateTemplate = async (template: PromptTemplate) => {
    try {
      await api.activatePromptTemplate(template.id);
      await loadTemplates(); // Reload to get updated is_active flags
      
      // Update local state to reflect the newly active template
      setActiveTemplate(template);
      setEditableSystemPrompt(template.instructions);
      setHasUnsavedChanges(false);
      
      // Load cached results for the newly activated template
      await loadQAResultsForTemplate(template.id);
      
      toast({
        title: "Template Activated",
        description: `${template.name} is now active`,
      });
    } catch (error) {
      console.error('Error activating template:', error);
      toast({
        title: "Error",
        description: "Failed to activate template",
        variant: "destructive",
      });
    }
  };

  const handleOpenNewTemplateModal = () => {
    setNewTemplateName('');
    setNewTemplateDescription('');
    // Start with default prompt for new templates
    setNewTemplateInstructions(defaultSystemPrompt);
    setActivateImmediately(true);
    setIsNewTemplateModalOpen(true);
  };

  const handleCloseNewTemplateModal = () => {
    setIsNewTemplateModalOpen(false);
    setNewTemplateName('');
    setNewTemplateDescription('');
    setNewTemplateInstructions('');
    setActivateImmediately(true);
  };

  const handleCreateNewTemplate = async () => {
    if (!newTemplateName.trim() || !newTemplateInstructions.trim() || !user?.id) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    try {
      const templateData = {
        name: newTemplateName.trim(),
        description: newTemplateDescription.trim() || `Template created on ${formatLocalDateTime(new Date().toISOString())}`,
        instructions: newTemplateInstructions.trim(),
        created_by: user.id
      };

      const newTemplate = await api.createPromptTemplate(templateData);
      
      if (activateImmediately) {
        await api.activatePromptTemplate(newTemplate.id);
      }
      
      await loadTemplates(); // Reload templates to get latest state
      
      if (activateImmediately) {
        setActiveTemplate(newTemplate);
        setEditableSystemPrompt(newTemplate.instructions);
        setHasUnsavedChanges(false);
      }
      
      handleCloseNewTemplateModal();
      
      toast({
        title: "Success",
        description: `Template "${newTemplateName}" ${activateImmediately ? 'created and activated' : 'created'} successfully`,
      });
    } catch (error) {
      console.error('Error creating template:', error);
      toast({
        title: "Error",
        description: "Failed to create template",
        variant: "destructive",
      });
    }
  };

  const handleOpenEditTemplateModal = (template: PromptTemplate) => {
    setEditingTemplate(template);
    setEditTemplateName(template.name);
    setEditTemplateDescription(template.description);
    setEditTemplateInstructions(template.instructions);
    setIsEditTemplateModalOpen(true);
  };

  const handleCloseEditTemplateModal = () => {
    setIsEditTemplateModalOpen(false);
    setEditingTemplate(null);
    setEditTemplateName('');
    setEditTemplateDescription('');
    setEditTemplateInstructions('');
  };

  const handleUpdateTemplate = async () => {
    if (!editTemplateName.trim() || !editTemplateInstructions.trim() || !editingTemplate) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }

    try {
      const templateData = {
        name: editTemplateName.trim(),
        description: editTemplateDescription.trim(),
        instructions: editTemplateInstructions.trim()
      };

      const updatedTemplate = await api.updatePromptTemplate(editingTemplate.id, templateData);
      await loadTemplates(); // Reload templates to get latest state
      
      // If this was the active template, update local state
      if (activeTemplate?.id === editingTemplate.id) {
        setActiveTemplate(updatedTemplate);
        setEditableSystemPrompt(updatedTemplate.instructions);
        setHasUnsavedChanges(false);
      }
      
      handleCloseEditTemplateModal();
      
      toast({
        title: "Success",
        description: `Template "${editTemplateName}" updated successfully`,
      });
    } catch (error) {
      console.error('Error updating template:', error);
      toast({
        title: "Error",
        description: "Failed to update template",
        variant: "destructive",
      });
    }
  };

  const handleDeleteTemplate = async () => {
    if (!editingTemplate) return;
    
    if (!confirm(`Are you sure you want to delete the template "${editingTemplate.name}"? This action cannot be undone.`)) {
      return;
    }
    
    try {
      await api.deletePromptTemplate(editingTemplate.id);
      
      if (activeTemplate?.id === editingTemplate.id) {
        setActiveTemplate(null);
        setEditableSystemPrompt(defaultSystemPrompt);
        setHasUnsavedChanges(false);
      }
      
      await loadTemplates();
      handleCloseEditTemplateModal();
      
      toast({
        title: "Template Deleted",
        description: `"${editingTemplate.name}" has been deleted successfully`,
      });
    } catch (error) {
      console.error('Error deleting template:', error);
      toast({
        title: "Error",
        description: "Failed to delete template",
        variant: "destructive",
      });
    }
  };

  const updateAllAnswers = async () => {
    if (!user?.id || qaQuestions.length === 0) return;
    
    setIsUpdating(true);
    
    try {
      const executeData: ExecuteQATestsRequest = {
        source_id: "68c1939a77ac17aa078792a3", // Fixed source ID as specified
        question_ids: qaQuestions.map(q => q.id)
      };
      
      const response = await api.executeQATests(executeData);
      
      // Update the Q&A tests with the results
      if (response && response.test_results) {
        setQaTests(prev => prev.map(qa => {
          const result = response.test_results.find(r => r.question_id === qa.id);
          if (result) {
            // Simple matching logic: check if expected answer keywords appear in actual response
            const expectedLower = qa.expectedAnswer.toLowerCase();
            const actualLower = result.actual_response.toLowerCase();
            const status = actualLower.includes(expectedLower) || 
                          expectedLower.split(' ').some(word => word.length > 3 && actualLower.includes(word))
                          ? 'matching' : 'different';
            
            return {
              ...qa,
              actualAnswer: result.actual_response,
              status: status as 'matching' | 'different',
              lastUpdated: parseUTCDate(result.timestamp),
              versionUsed: activeTemplate ? 1 : 0,
              systemPromptVersion: response.template_name || 'Default'
            };
          }
          return qa;
        }));
        
        toast({
          title: "Success",
          description: `${response.executed_questions} of ${response.total_questions} tests executed successfully.`,
        });
      } else {
        toast({
          title: "Warning",
          description: "Tests executed but no results received",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Error executing Q&A tests:', error);
      toast({
        title: "Error",
        description: "Failed to execute Q&A tests",
        variant: "destructive",
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const addNewQuestion = async () => {
    if (!newQuestion.trim() || !newExpectedAnswer.trim() || !user?.id) return;
    
    try {
      if (editingId) {
        // Update existing question
        const updateData = {
          question: newQuestion.trim(),
          expected_answer: newExpectedAnswer.trim()
        };
        
        await api.updateQAQuestion(editingId, updateData);
        await loadQAQuestions(); // Reload questions
        
        toast({
          title: "Success",
          description: "Question updated successfully",
        });
      } else {
        // Add new question
        const questionData = {
          question: newQuestion.trim(),
          expected_answer: newExpectedAnswer.trim(),
          category: '',
          difficulty: '',
          created_by: user.id
        };
        
        await api.createQAQuestion(questionData);
        await loadQAQuestions(); // Reload questions
        
        toast({
          title: "Success",
          description: "New question added successfully",
        });
      }
      
      setNewQuestion('');
      setNewExpectedAnswer('');
      setEditingId(null);
      setIsDialogOpen(false);
    } catch (error) {
      console.error('Error saving question:', error);
      toast({
        title: "Error",
        description: "Failed to save question",
        variant: "destructive",
      });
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
    setNewQuestion('');
    setNewExpectedAnswer('');
    setEditingId(null);
  };

  const deleteQuestion = async (id: string) => {
    try {
      await api.deleteQAQuestion(id);
      await loadQAQuestions(); // Reload questions
      
      toast({
        title: "Success", 
        description: "Question deleted successfully",
      });
    } catch (error) {
      console.error('Error deleting question:', error);
      toast({
        title: "Error",
        description: "Failed to delete question",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      
      {/* Header with Back Button and Title */}
      <div className="mb-6 flex items-center gap-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/agents')}
          className="flex items-center gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <div>
          <h1 className="text-2xl font-bold">Chat Agent Details</h1>
          <p className="text-muted-foreground">Manage prompt templates and test Q&A interactions</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[calc(100vh-168px)]">
        {/* Left Panel - Tabbed Interface */}
        <div className="bg-card rounded-lg border h-full">
          <RegulationTabs
            tabs={[
              {
                value: "instructions",
                label: "Instructions",
                content: (
                  <div className="space-y-4 h-full flex flex-col">
                     <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-muted-foreground">
                            {activeTemplate ? activeTemplate.name : 'No Template'}
                          </span>
                          {activeTemplate?.is_active && (
                            <Badge variant="secondary" className="text-xs">
                              Active
                            </Badge>
                          )}
                        </div>
                         <div className="flex items-center gap-2">
                           {hasUnsavedChanges && (
                             <Button
                               onClick={handleCancelChanges}
                               size="sm"
                               variant="outline"
                               className="bg-red-500 text-white border-red-500 hover:bg-red-600 hover:text-red-100 hover:border-red-600"
                             >
                               Cancel
                             </Button>
                           )}
                          <Button
                            onClick={handleSaveSystemPrompt}
                            disabled={!hasUnsavedChanges}
                            size="sm"
                            variant={hasUnsavedChanges ? "default" : "outline"}
                          >
                            <Save className="h-4 w-4 mr-2" />
                            Save
                          </Button>
                         </div>
                     </div>
                    
                    <Textarea
                      value={editableSystemPrompt}
                      onChange={(e) => handleSystemPromptChange(e.target.value)}
                      className="flex-1 min-h-[400px] font-mono text-sm"
                      placeholder="Enter your system prompt..."
                    />
                  </div>
                )
              },
              {
                value: "templates",
                label: "Templates",
                content: (
                  <div className="h-full p-4 space-y-4">
                    <div className="flex justify-between items-center">
                      <h3 className="text-lg font-semibold">Prompt Templates</h3>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">
                          {templates.length} template{templates.length !== 1 ? 's' : ''}
                        </Badge>
                        <Button
                          onClick={handleOpenNewTemplateModal}
                          size="sm"
                          className="h-7"
                        >
                          <Plus className="h-4 w-4 mr-2" />
                          New Template
                        </Button>
                      </div>
                    </div>
                    
                    {isLoading ? (
                      <div className="flex items-center justify-center h-32">
                        <div className="animate-spin h-8 w-8 border border-current border-t-transparent rounded-full" />
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {templates
                          .sort((a, b) => {
                            // Active template first
                            if (a.is_active && !b.is_active) return -1;
                            if (!a.is_active && b.is_active) return 1;
                            return 0;
                          })
                          .map((template) => (
                          <Card 
                            key={template.id} 
                            className={`cursor-pointer transition-colors ${activeTemplate?.id === template.id ? 'bg-shakespeare-100 shadow-none border-none' : ''}`}
                            onClick={() => handleOpenEditTemplateModal(template)}
                          >
                            <CardHeader className="pb-2">
                              <div className="flex justify-between items-start">
                                 <div>
                                   <CardTitle className={`text-sm font-medium ${activeTemplate?.id === template.id ? 'text-shakespeare-900' : ''}`}>{template.name}</CardTitle>
                                   <p className={`text-xs mt-1 ${activeTemplate?.id === template.id ? 'text-shakespeare-900' : 'text-muted-foreground'}`}>{template.description}</p>
                                 </div>
                                <div className="flex items-center gap-2">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenEditTemplateModal(template);
                                    }}
                                    className="h-6 w-6 p-0"
                                    title="Edit this template"
                                  >
                                    <Edit className="h-3 w-3" />
                                  </Button>
                                </div>
                              </div>
                            </CardHeader>
                            <CardContent className="pt-0">
                              <div className="flex justify-between items-end">
                                 <div className={`text-xs ${activeTemplate?.id === template.id ? 'text-shakespeare-900' : 'text-muted-foreground'}`}>
                                   Created: {formatLocalDate(template.date_created)}
                                 </div>
                                {!template.is_active && (
                                  <Button
                                    size="sm"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleActivateTemplate(template);
                                    }}
                                    className="h-7"
                                  >
                                    Activate
                                  </Button>
                                )}
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    )}
                  </div>
                )
              }
            ]}
            defaultValue="instructions"
          />
        </div>

        {/* Right Panel - Q&A Testing Interface */}
        <div className="flex flex-col bg-card rounded-lg border h-full">
          {/* Header */}
          <div className="p-4 border-b flex justify-between items-center">
            <div>
              <h3 className="font-medium">Q&A Testing</h3>
              <div className="flex items-center gap-2">
                {qaTests.some(test => test.actualAnswer && test.lastUpdated) && (
                  <Badge variant="outline" className="text-xs">
                    Cached Results
                  </Badge>
                )}
              </div>
            </div>
            
            <div className="flex gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button 
                    onClick={updateAllAnswers} 
                    disabled={isUpdating || qaQuestions.length === 0}
                    variant="outline"
                    size="icon"
                  >
                    {isUpdating ? (
                      <div className="animate-spin h-4 w-4 border border-current border-t-transparent rounded-full" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{qaTests.some(test => test.actualAnswer && test.lastUpdated) ? 'Re-Execute All Tests' : 'Execute All Tests'}</p>
                </TooltipContent>
              </Tooltip>
              
              <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button size="icon">
                        <Plus className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Add Question</p>
                    </TooltipContent>
                  </Tooltip>
                </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{editingId ? 'Edit Test Question' : 'Add New Test Question'}</DialogTitle>
                      <DialogDescription>
                        {editingId ? 'Update the question and its expected answer.' : 'Create a new question with its expected answer to test the AI agent.'}
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div>
                        <Label htmlFor="question">Question</Label>
                        <Textarea
                          id="question"
                          value={newQuestion}
                          onChange={(e) => setNewQuestion(e.target.value)}
                          placeholder="Enter your test question..."
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label htmlFor="expected">Expected Answer</Label>
                        <Textarea
                          id="expected"
                          value={newExpectedAnswer}
                          onChange={(e) => setNewExpectedAnswer(e.target.value)}
                          placeholder="Enter the expected answer..."
                          className="mt-1"
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={handleDialogClose}>
                        Cancel
                      </Button>
                      <Button onClick={addNewQuestion} disabled={!newQuestion.trim() || !newExpectedAnswer.trim()}>
                        {editingId ? 'Update Question' : 'Add Question'}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
            </div>
          </div>

          {/* Q&A List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 max-h-[calc(100vh-300px)] scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent hover:scrollbar-thumb-gray-400">
            {/* Search Bar */}
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search questions..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 pr-10"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            
            {qaTests
              .filter((qa) => 
                qa.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
                qa.expectedAnswer.toLowerCase().includes(searchQuery.toLowerCase())
              )
              .map((qa) => (
              <Card key={qa.id} className="relative bg-white border border-border">
                <CardHeader className="pb-3">
                  <div className="flex justify-between items-start">
                    <div className="flex items-start gap-2 flex-1">
                      <CardTitle className="text-base font-bold flex-1">
                        Q. {highlightText(qa.question, searchQuery)}
                      </CardTitle>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => editQuestion(qa)}
                      >
                        <Edit className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => deleteQuestion(qa.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-3">
                    <div>
                      <Label className="text-xs text-muted-foreground">Actual Answer</Label>
                      <div className="mt-1 p-2 bg-muted/30 rounded text-xs">
                        {isUpdating ? (
                          <div className="flex items-center gap-2">
                            <div className="animate-spin h-3 w-3 border border-current border-t-transparent rounded-full" />
                            Updating...
                          </div>
                        ) : (
                          qa.actualAnswer || "Not tested yet"
                        )}
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Expected Answer</Label>
                      <div className="mt-1 p-2 bg-muted/30 rounded text-xs">
                        {highlightText(qa.expectedAnswer, searchQuery)}
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-xs text-muted-foreground">
                    {qa.lastUpdated && (
                      <span>Last updated: {formatLocalDateTime(qa.lastUpdated)}</span>
                    )}
                    {qa.systemPromptVersion && (
                      <span className="px-2 py-1 bg-shakespeare-100 text-shakespeare-700 rounded-full text-xs">
                        {qa.systemPromptVersion}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>

      {/* New Template Modal */}
      <Dialog open={isNewTemplateModalOpen} onOpenChange={setIsNewTemplateModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Template</DialogTitle>
            <DialogDescription>
              Create a new prompt template for the chat agent. You can optionally activate it immediately.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="template-name" className="text-sm font-medium">
                Template Name *
              </Label>
              <Input
                id="template-name"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="e.g., Customer Service Agent v2"
                className="mt-1"
              />
            </div>
            
            <div>
              <Label htmlFor="template-description" className="text-sm font-medium">
                Description
              </Label>
              <Input
                id="template-description"
                value={newTemplateDescription}
                onChange={(e) => setNewTemplateDescription(e.target.value)}
                placeholder="Brief description of this template's purpose"
                className="mt-1"
              />
            </div>
            
            <div>
              <Label htmlFor="template-instructions" className="text-sm font-medium">
                Instructions *
              </Label>
              <Textarea
                id="template-instructions"
                value={newTemplateInstructions}
                onChange={(e) => setNewTemplateInstructions(e.target.value)}
                className="mt-1 min-h-[300px] font-mono text-sm"
                placeholder="Enter the system prompt instructions..."
              />
            </div>
            
            <div className="flex items-center space-x-2">
              <Checkbox
                id="activate-immediately"
                checked={activateImmediately}
                onCheckedChange={(checked) => setActivateImmediately(checked as boolean)}
              />
              <Label htmlFor="activate-immediately" className="text-sm">
                Activate this template immediately after creation
              </Label>
            </div>
          </div>
          
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={handleCloseNewTemplateModal}>
              Cancel
            </Button>
            <Button 
              onClick={handleCreateNewTemplate}
              disabled={!newTemplateName.trim() || !newTemplateInstructions.trim()}
            >
              {activateImmediately ? 'Create & Activate' : 'Create Template'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Template Modal */}
      <Dialog open={isEditTemplateModalOpen} onOpenChange={setIsEditTemplateModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Template</DialogTitle>
            <DialogDescription>
              Edit the selected prompt template. Changes will be saved immediately.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="edit-template-name" className="text-sm font-medium">
                Template Name *
              </Label>
              <Input
                id="edit-template-name"
                value={editTemplateName}
                onChange={(e) => setEditTemplateName(e.target.value)}
                placeholder="e.g., Customer Service Agent v2"
                className="mt-1"
              />
            </div>
            
            <div>
              <Label htmlFor="edit-template-description" className="text-sm font-medium">
                Description
              </Label>
              <Input
                id="edit-template-description"
                value={editTemplateDescription}
                onChange={(e) => setEditTemplateDescription(e.target.value)}
                placeholder="Brief description of this template's purpose"
                className="mt-1"
              />
            </div>
            
            <div>
              <Label htmlFor="edit-template-instructions" className="text-sm font-medium">
                Instructions *
              </Label>
              <Textarea
                id="edit-template-instructions"
                value={editTemplateInstructions}
                onChange={(e) => setEditTemplateInstructions(e.target.value)}
                className="mt-1 min-h-[300px] font-mono text-sm"
                placeholder="Enter the system prompt instructions..."
              />
            </div>
          </div>
          
          <DialogFooter className="flex justify-start items-center gap-2">
            <Button 
              variant="destructive" 
              onClick={handleDeleteTemplate}
              className="flex items-center gap-2"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
            <Button variant="outline" onClick={handleCloseEditTemplateModal}>
              Cancel
            </Button>
            <Button 
              onClick={handleUpdateTemplate}
              disabled={!editTemplateName.trim() || !editTemplateInstructions.trim()}
            >
              Update Template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}