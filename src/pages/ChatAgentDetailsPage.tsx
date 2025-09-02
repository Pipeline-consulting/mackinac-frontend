import { useState, useEffect } from "react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Plus, Play, Edit, Trash2 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "../hooks/use-toast";
import { api } from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Label } from "../components/ui/label";
import { Alert, AlertDescription } from "../components/ui/alert";

interface QATest {
  id: string;
  question: string;
  actualAnswer: string;
  expectedAnswer: string;
  feedbackResponse?: string;
  lastUpdated?: Date;
  status?: 'matching' | 'different' | 'pending';
}

export default function ChatAgentDetailsPage() {
  const { user } = useAuth();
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

  const systemPrompt = `You are a helpful AI assistant designed to provide general assistance and conversation. You are knowledgeable, friendly, and aim to be as helpful as possible to users.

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

  // Generate conversation ID on component mount
  useEffect(() => {
    const generateConversationId = () => {
      const timestamp = Date.now();
      const randomStr = Math.random().toString(36).substring(2, 9);
      return `chat_conv_${timestamp}_${randomStr}`;
    };
    
    setConversationId(generateConversationId());
  }, []);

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
          ? { ...qa, actualAnswer, status, lastUpdated: new Date() }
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
      
      <div className="mb-6">
        <h1 className="text-2xl font-bold mb-2">Chat Agent</h1>
        <p className="text-muted-foreground">General-purpose conversational AI assistant</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[calc(100vh-200px)]">
        {/* Left Panel - System Prompt */}
        <div className="space-y-4">
          <div className="bg-card rounded-lg border p-6 h-full">
            <h2 className="text-lg font-semibold mb-4">System Prompt</h2>
            <div className="space-y-4">
              <div className="bg-muted/50 rounded-lg p-4">
                <pre className="text-sm whitespace-pre-wrap font-mono text-muted-foreground">
                  {systemPrompt}
                </pre>
              </div>
            </div>
          </div>
        </div>

        {/* Right Panel - Q&A Testing Interface */}
        <div className="flex flex-col bg-card rounded-lg border h-full">
          {/* Header */}
          <div className="p-4 border-b flex justify-between items-center">
            <div>
              <h3 className="font-medium">Q&A Testing</h3>
              <p className="text-sm text-muted-foreground">Test questions and expected responses</p>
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
                  {qa.lastUpdated && (
                    <p className="text-xs text-muted-foreground">
                      Last updated: {qa.lastUpdated.toLocaleString()}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}