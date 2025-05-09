
import { useParams, Link } from "react-router-dom";
import { mockRegulationDetail, mockRegulations } from "../data/mockData";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { ThumbsUp, ThumbsDown, Bookmark, ArrowLeft, Send } from "lucide-react";
import { useState } from "react";
import { useSavedRegulations } from "../contexts/SavedRegulationsContext";
import { toast } from "@/components/ui/use-toast";
import { StatusBadge } from "../components/StatusBadge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

export default function RegulationDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const { isSaved, toggleSavedRegulation } = useSavedRegulations();
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([
    {
      id: "1",
      content: "Hello! I can help you understand Rule 2019-101 LR about Skilled Trades Regulation. What would you like to know?",
      sender: "agent"
    }
  ]);
  
  // Find the current regulation data from mockRegulations using the id param
  const currentRegulation = mockRegulations.find(reg => reg.id === id);
  
  // New state for feedback dialog
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<"like" | "dislike">("like");
  const [feedbackText, setFeedbackText] = useState("");
  
  const saved = id ? isSaved(id) : false;
  
  const sendMessage = () => {
    if (!message.trim()) return;
    
    // Add user message
    setMessages([
      ...messages,
      {
        id: `user-${Date.now()}`,
        content: message,
        sender: "user"
      }
    ]);
    
    // Clear input
    setMessage("");
  };
  
  const handleLike = () => {
    setLiked(!liked);
    if (disliked) setDisliked(false);
    
    // Open feedback dialog with like type
    setFeedbackType("like");
    setFeedbackOpen(true);
  };
  
  const handleDislike = () => {
    setDisliked(!disliked);
    if (liked) setLiked(false);
    
    // Open feedback dialog with dislike type
    setFeedbackType("dislike");
    setFeedbackOpen(true);
  };
  
  const handleSave = () => {
    if (id) {
      toggleSavedRegulation(id);
      toast({
        title: saved ? "Regulation removed from saved" : "Regulation saved",
        description: saved ? "This regulation has been removed from your saved list." : "This regulation has been added to your saved list.",
        duration: 3000,
      });
    }
  };
  
  const handleFeedbackSubmit = () => {
    // In a real implementation, this would save to your backend
    // For now, we'll just show a toast notification
    if (feedbackText.trim()) {
      toast({
        title: `Feedback ${feedbackType === "like" ? "positive" : "negative"} submitted`,
        description: "Your feedback has been saved to the AI training data.",
        duration: 3000,
      });
      
      // Close the dialog and reset the feedback text
      setFeedbackOpen(false);
      setFeedbackText("");
    } else {
      toast({
        title: "Feedback text required",
        description: "Please provide some feedback before submitting.",
        variant: "destructive",
        duration: 3000,
      });
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] p-6">
      <div className="mb-6">
        <Link to="/" className="inline-flex items-center text-sm text-primary hover:underline">
          <ArrowLeft className="h-4 w-4 mr-1" />
          <span>Back</span>
        </Link>
        
        <div className="flex justify-between items-start mt-2">
          <div>
            {currentRegulation && (
              <>
                <div className="text-sm text-muted-foreground">{currentRegulation.regulationId}</div>
                <h1 className="text-2xl font-bold">{currentRegulation.title}</h1>
              </>
            )}
          </div>
          <Button variant="outline" onClick={handleSave} className={saved ? "bg-primary/10" : ""}>
            <Bookmark className={`h-4 w-4 mr-2 ${saved ? "fill-primary" : ""}`} />
            {saved ? "Saved" : "Save"}
          </Button>
        </div>
      </div>
      
      <div className="flex flex-col md:flex-row gap-6 flex-1 overflow-hidden">
        {/* Left panel - Chat (previously on the right) */}
        <div className="w-full md:w-1/2 border rounded-lg bg-card flex flex-col">
          <div className="p-4 border-b">
            <h2 className="font-medium">Chat with Rule Assistant</h2>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-lg p-3 ${
                  msg.sender === 'agent' 
                    ? 'bg-secondary text-secondary-foreground' 
                    : 'bg-primary text-primary-foreground'
                }`}>
                  {msg.content}
                </div>
              </div>
            ))}
          </div>
          
          <div className="border-t p-4">
            <div className="flex gap-2">
              <input 
                type="text" 
                placeholder="Type your question..." 
                className="flex-1 border rounded-md px-3 py-2 text-sm"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    sendMessage();
                  }
                }}
              />
              <Button size="sm" onClick={sendMessage}>
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
        
        {/* Right panel - Rule content (previously on the left) */}
        <div className="w-full md:w-1/2 border rounded-lg bg-card overflow-hidden flex flex-col">
          <Tabs defaultValue="summary" className="h-full flex flex-col">
            <TabsList className="w-full grid grid-cols-3 h-auto p-0 bg-transparent border-b rounded-none">
              <TabsTrigger value="summary" className="rounded-none border-b-2 data-[state=active]:border-primary py-3">
                Rule Summary
              </TabsTrigger>
              <TabsTrigger value="timeline" className="rounded-none border-b-2 data-[state=active]:border-primary py-3">
                Timeline
              </TabsTrigger>
              <TabsTrigger value="commentary" className="rounded-none border-b-2 data-[state=active]:border-primary py-3">
                AI Commentary
              </TabsTrigger>
            </TabsList>
            
            <div className="flex-1 overflow-auto">
              <TabsContent value="summary" className="p-6 space-y-4 h-full m-0">
                {currentRegulation && (
                  <>
                    <div className="flex justify-between items-start">
                      <div className="w-full">
                        {/* Title: Rule Set Number + Rule Set Title (matching feed layout) */}
                        <div className="flex items-baseline gap-2 mb-1">
                          <span className="text-sm font-medium text-muted-foreground">{currentRegulation.regulationId}</span>
                          <h3 className="text-lg font-medium">{currentRegulation.title}</h3>
                        </div>
                        
                        {/* Department - Bureau (matching feed layout) */}
                        <div className="text-sm text-muted-foreground mb-2">
                          {currentRegulation.department} - {currentRegulation.division}
                        </div>
                        
                        {/* Quick Summary (matching feed layout) */}
                        <p className="text-sm mb-3">{currentRegulation.description}</p>
                        
                        <div className="mt-6 text-sm text-muted-foreground">
                          Source: <a href="https://ars.apps.lara.state.mi.us/" target="_blank" rel="noopener noreferrer" className="hover:underline">https://ars.apps.lara.state.mi.us/</a>
                        </div>
                        
                        {/* Filing Date and Effective Date (matching feed layout) */}
                        <div className="flex justify-between items-center mt-3 text-xs">
                          <div className="flex items-center gap-4">
                            <div>
                              <span className="text-muted-foreground">Filed:</span> {currentRegulation.filed}
                            </div>
                            <div>
                              <span className="text-muted-foreground">Effective:</span> {currentRegulation.effective}
                            </div>
                          </div>
                          
                          <div>
                            <StatusBadge status={currentRegulation.status} />
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex space-x-2">
                        <Button variant="ghost" onClick={handleLike} className={liked ? "text-green-600" : ""}>
                          <ThumbsUp className={`h-4 w-4 ${liked ? "fill-green-600" : ""}`} />
                        </Button>
                        <Button variant="ghost" onClick={handleDislike} className={disliked ? "text-red-600" : ""}>
                          <ThumbsDown className={`h-4 w-4 ${disliked ? "fill-red-600" : ""}`} />
                        </Button>
                      </div>
                    </div>
                    
                    {/* Additional content from mockRegulationDetail */}
                    <div>
                      <h3 className="text-md font-medium mb-2">Key Features:</h3>
                      <ul className="list-disc pl-6 space-y-1">
                        {mockRegulationDetail.keyFeatures.map((feature, index) => (
                          <li key={index}>{feature}</li>
                        ))}
                      </ul>
                    </div>
                    
                    <Button variant="outline" className="mt-4">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-4 w-4 mr-2"
                      >
                        <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                        <polyline points="14 2 14 8 20 8" />
                      </svg>
                      View Full Rulemaking Request (RFR)
                    </Button>
                  </>
                )}
              </TabsContent>
              
              <TabsContent value="timeline" className="p-6 h-full m-0 overflow-auto">
                <h2 className="text-xl font-medium mb-4">Timeline</h2>
                <div className="space-y-4">
                  {mockRegulationDetail.timeline.map((item, index) => (
                    <div key={index} className="timeline-item relative pl-6 pb-6 border-l">
                      <div className="absolute w-3 h-3 bg-primary rounded-full -left-1.5 mt-1.5 flex items-center justify-center">
                        <div className="w-1.5 h-1.5 bg-background rounded-full"></div>
                      </div>
                      <div className="font-medium">{item.stage}</div>
                      <div className="text-sm text-muted-foreground mb-1">{item.date}</div>
                      <p className="text-sm">{item.description}</p>
                    </div>
                  ))}
                </div>
              </TabsContent>
              
              <TabsContent value="commentary" className="divide-y h-full m-0 overflow-auto">
                {mockRegulationDetail.commentary.map((comment, index) => (
                  <div key={index} className="p-6">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h3 className="font-medium">{comment.expert}</h3>
                        <div className="flex items-center space-x-3 text-sm">
                          <span className="bg-secondary text-secondary-foreground px-2 py-0.5 rounded">{comment.type}</span>
                          <span className="text-muted-foreground">{comment.date}</span>
                        </div>
                      </div>
                      <div className="flex space-x-2">
                        <Button variant="ghost" size="sm">
                          <ThumbsUp className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm">
                          <ThumbsDown className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <p>{comment.content}</p>
                  </div>
                ))}
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </div>
      
      {/* Feedback Dialog */}
      <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {feedbackType === "like" ? "What did you like about this regulation?" : "What issues did you find with this regulation?"}
            </DialogTitle>
            <DialogDescription>
              Your feedback helps train our AI to better understand regulations.
            </DialogDescription>
          </DialogHeader>
          
          <Textarea
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            placeholder="Please provide specific feedback..."
            className="min-h-[100px]"
          />
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setFeedbackOpen(false)}>Cancel</Button>
            <Button onClick={handleFeedbackSubmit}>Submit Feedback</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
