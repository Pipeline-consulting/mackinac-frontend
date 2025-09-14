import { useState, useEffect } from "react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Plus, Play, Edit, Trash2, Save, Upload } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "../hooks/use-toast";
import { api } from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Label } from "../components/ui/label";
import { Alert, AlertDescription } from "../components/ui/alert";
import { RegulationTabs } from "../components/RegulationTabs";
import { VersionControl } from "../components/VersionControl";
import { versionControl } from "../utils/versionControl";
import { QATest } from "../types/index";
import { AgentVersion } from "../types/version";
import { Badge } from "../components/ui/badge";


export default function ChatAgentDetailsPage() {
  const { user } = useAuth();
  const agentId = "chat-agent"; // Fixed ID for the chat agent
  
  // Q&A Testing State
  const [qaTests, setQaTests] = useState<QATest[]>([
    {
      id: '1',
      question: 'What is your primary purpose?',
      actualAnswer: '',
      expectedAnswer: 'I am a helpful AI assistant designed to provide general assistance and conversation.',
      status: 'pending'
    },
    {
      id: '2', 
      question: 'How should you respond when you don\'t know something?',
      actualAnswer: '',
      expectedAnswer: 'I should admit when I don\'t know something and be honest about my limitations.',
      status: 'pending'
    }
  ]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [newExpectedAnswer, setNewExpectedAnswer] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string>('');
  const [feedbackInputs, setFeedbackInputs] = useState<Record<string, string>>({});

  // System Prompt & Version Control State
  const [editableSystemPrompt, setEditableSystemPrompt] = useState('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [currentVersion, setCurrentVersion] = useState<number>(1);
  const [versions, setVersions] = useState<AgentVersion[]>([]);
  const [publishedVersion, setPublishedVersion] = useState<AgentVersion | null>(null);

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
    const generateConversationId = () => {
      const timestamp = Date.now();
      const randomStr = Math.random().toString(36).substring(2, 9);
      return `chat_conv_${timestamp}_${randomStr}`;
    };
    
    setConversationId(generateConversationId());
    loadCurrentVersion();
  }, []);

  const loadCurrentVersion = () => {
    const loadedVersions = versionControl.getVersions(agentId);
    const published = versionControl.getPublishedVersion(agentId);
    setVersions(loadedVersions);
    setPublishedVersion(published);
    
    if (loadedVersions.length > 0) {
      const latestVersion = loadedVersions[0];
      setEditableSystemPrompt(latestVersion.instructions);
      setCurrentVersion(latestVersion.version);
    } else {
      setEditableSystemPrompt(defaultSystemPrompt);
      setCurrentVersion(1);
    }
    setHasUnsavedChanges(false);
  };

  const handleSystemPromptChange = (value: string) => {
    setEditableSystemPrompt(value);
    setHasUnsavedChanges(value !== getCurrentSystemPrompt());
  };

  const getCurrentSystemPrompt = () => {
    const latestVersion = versions[0];
    return latestVersion ? latestVersion.instructions : defaultSystemPrompt;
  };

  const handleSaveSystemPrompt = () => {
    if (!hasUnsavedChanges) return;

    const name = `Chat Agent v${currentVersion + 1}`;
    const description = `Updated system prompt at ${new Date().toLocaleString()}`;
    
    versionControl.saveVersion(agentId, name, description, editableSystemPrompt);
    
    setCurrentVersion(currentVersion + 1);
    setHasUnsavedChanges(false);
    loadCurrentVersion();
    
    toast({
      title: "Success",
      description: `System prompt saved as Version ${currentVersion + 1}`,
    });
  };

  const handleCancelChanges = () => {
    setEditableSystemPrompt(getCurrentSystemPrompt());
    setHasUnsavedChanges(false);
  };

  const handleVersionRevert = (version: AgentVersion) => {
    setEditableSystemPrompt(version.instructions);
    setCurrentVersion(version.version);
    setHasUnsavedChanges(false);
    
    toast({
      title: "Success",
      description: `Reverted to Version ${version.version}`,
    });
  };

  const handlePublishPrompt = () => {
    if (hasUnsavedChanges) {
      toast({
        title: "Unsaved Changes",
        description: "Please save your changes before publishing.",
        variant: "destructive"
      });
      return;
    }

    const currentVersionObj = versions.find(v => v.version === currentVersion);
    
    if (currentVersionObj) {
      versionControl.publishVersion(agentId, currentVersionObj.id);
      setPublishedVersion(currentVersionObj);
      toast({
        title: "Version Published",
        description: `Version ${currentVersion} is now live`,
      });
    }
  };

  const updateSingleAnswer = async (qaTest: QATest) => {
    if (!user?.id) return;
    
    setUpdatingId(qaTest.id);
    
    try {
      const data = await api.sendChatMessage({
        user_id: user.id,
        query: qaTest.question,
        conversation_id: `${conversationId}_${qaTest.id}`,
        source_id: "general-chat"
      });
      
      const actualAnswer = data.response || "No response received";
      const status = actualAnswer.toLowerCase().includes(qaTest.expectedAnswer.toLowerCase()) ? 'matching' : 'different';
      
      setQaTests(prev => prev.map(qa => 
        qa.id === qaTest.id 
          ? { 
              ...qa, 
              actualAnswer, 
              status, 
              lastUpdated: new Date(),
              versionUsed: currentVersion,
              systemPromptVersion: `Version ${currentVersion}`
            }
          : qa
      ));
      
    } catch (error) {
      console.error('Error updating answer:', error);
      toast({
        title: "Error",
        description: `Failed to update answer for: ${qaTest.question}`,
        variant: "destructive",
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const updateAllAnswers = async () => {
    if (!user?.id) return;
    
    setIsUpdating(true);
    
    for (const qaTest of qaTests) {
      await updateSingleAnswer(qaTest);
    }
    
    setIsUpdating(false);
    toast({
      title: "Success",
      description: "All answers have been updated",
    });
  };

  const addNewQuestion = () => {
    if (!newQuestion.trim() || !newExpectedAnswer.trim()) return;
    
    if (editingId) {
      // Update existing question
      setQaTests(prev => prev.map(qa => 
        qa.id === editingId 
          ? { ...qa, question: newQuestion, expectedAnswer: newExpectedAnswer, actualAnswer: '', status: 'pending' as const }
          : qa
      ));
      toast({
        title: "Success",
        description: "Question updated successfully",
      });
    } else {
      // Add new question
      const newQA: QATest = {
        id: Date.now().toString(),
        question: newQuestion,
        actualAnswer: '',
        expectedAnswer: newExpectedAnswer,
        status: 'pending'
      };
      setQaTests(prev => [...prev, newQA]);
      toast({
        title: "Success",
        description: "New question added successfully",
      });
    }
    
    setNewQuestion('');
    setNewExpectedAnswer('');
    setEditingId(null);
    setIsDialogOpen(false);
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

  const deleteQuestion = (id: string) => {
    setQaTests(prev => prev.filter(qa => qa.id !== id));
    toast({
      title: "Success", 
      description: "Question deleted successfully",
    });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <Alert className="mb-6">
        <AlertDescription>
          🚧 This feature is still in development and may have limited functionality.
        </AlertDescription>
      </Alert>
      
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold mb-2">Chat Agent</h1>
          <p className="text-muted-foreground">General-purpose conversational AI assistant</p>
        </div>
        <Button 
          onClick={handlePublishPrompt}
          disabled={hasUnsavedChanges}
          size="sm"
          className="shrink-0"
        >
          <Upload className="h-4 w-4 mr-2" />
          Publish
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[calc(100vh-200px)]">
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
                       <h3 className="text-lg font-semibold">System Prompt</h3>
                       <div className="flex items-center gap-2">
                         <div className="flex items-center gap-2">
                           <span className="text-sm text-muted-foreground">
                             Version {currentVersion}
                           </span>
                           {publishedVersion?.version === currentVersion && (
                             <Badge variant="secondary" className="text-xs">
                               Published
                             </Badge>
                           )}
                         </div>
                        <Button
                          onClick={handleSaveSystemPrompt}
                          disabled={!hasUnsavedChanges}
                          size="sm"
                          variant={hasUnsavedChanges ? "default" : "outline"}
                        >
                          <Save className="h-4 w-4 mr-2" />
                          Save
                        </Button>
                        {hasUnsavedChanges && (
                          <Button
                            onClick={handleCancelChanges}
                            size="sm"
                            variant="outline"
                            className="border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300"
                          >
                            Cancel
                          </Button>
                        )}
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
                value: "versions",
                label: "Versions",
                content: (
                  <div className="h-full">
                    <VersionControl
                      agentId={agentId}
                      currentName={`Chat Agent v${currentVersion}`}
                      currentDescription={`Current system prompt version`}
                      currentInstructions={editableSystemPrompt}
                      onRevert={handleVersionRevert}
                      hasUnsavedChanges={hasUnsavedChanges}
                    />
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
              <p className="text-sm text-muted-foreground">
                Test questions and expected responses • Using Version {currentVersion}
              </p>
            </div>
            
            <div className="flex gap-2">
              <Button 
                onClick={updateAllAnswers} 
                disabled={isUpdating || qaTests.length === 0}
                variant="outline"
              >
                {isUpdating ? (
                  <>
                    <div className="animate-spin h-4 w-4 border border-current border-t-transparent rounded-full mr-2" />
                    Updating...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 mr-2" />
                    Update All
                  </>
                )}
              </Button>
              
                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm">
                      <Plus className="h-4 w-4 mr-2" />
                      Add Question
                    </Button>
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
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {qaTests.map((qa) => (
              <Card key={qa.id} className="relative">
                <CardHeader className="pb-3">
                  <div className="flex justify-between items-start">
                    <CardTitle className="text-sm font-medium">{qa.question}</CardTitle>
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
                        {updatingId === qa.id ? (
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
                        {qa.expectedAnswer}
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-xs text-muted-foreground">
                    {qa.lastUpdated && (
                      <span>Last updated: {qa.lastUpdated.toLocaleString()}</span>
                    )}
                    {qa.versionUsed && (
                      <span className="px-2 py-1 bg-shakespeare-100 text-shakespeare-700 rounded-full">
                        v{qa.versionUsed}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}