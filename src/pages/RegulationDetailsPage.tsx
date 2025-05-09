import { useParams, Link } from "react-router-dom";
import { mockRegulationDetail, mockRegulations } from "../data/mockData";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { ThumbsUp, ThumbsDown, Bookmark, ArrowLeft, Send, Circle, PlusCircle, Trash2, Edit } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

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
  
  // New state for training content
  const [trainingContents, setTrainingContents] = useState<{
    id: string;
    title: string;
    content: string;
    source: "summary" | "commentary";
    date: string;
  }[]>([]);
  
  // New state for training dialog
  const [trainingDialogOpen, setTrainingDialogOpen] = useState(false);
  const [trainingSource, setTrainingSource] = useState<"summary" | "commentary">("summary");
  const [trainingTitle, setTrainingTitle] = useState("");
  const [trainingContent, setTrainingContent] = useState("");
  const [editingTrainingId, setEditingTrainingId] = useState<string | null>(null);
  
  const saved = id ? isSaved(id) : false;
  
  // Create a timeline array with the provided dates
  const timeline = [
    {
      stage: "Regulatory Impact Statement Received",
      date: "November 22, 2021",
      description: "The regulatory impact statement was received for review."
    },
    {
      stage: "Regulatory Impact Statement Approved",
      date: "January 10, 2022",
      description: "The regulatory impact statement was approved."
    },
    {
      stage: "Draft Rule Language Approved",
      date: "January 14, 2022",
      description: "The draft language for the rule was approved."
    },
    {
      stage: "Joint Committee on Administrative Rules Report Approved",
      date: "January 13, 2023",
      description: "JCAR approved the report for the regulation."
    },
    {
      stage: "Filing Date",
      date: "March 29, 2023",
      description: "The rule was officially filed with the Secretary of State."
    },
    {
      stage: "Effective Date",
      date: "June 27, 2023",
      description: "The rule became effective and enforceable."
    }
  ];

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

  // New functions for training content management
  const openAddTrainingDialog = (source: "summary" | "commentary") => {
    setTrainingSource(source);
    setTrainingTitle("");
    setTrainingContent("");
    setEditingTrainingId(null);
    setTrainingDialogOpen(true);
  };

  const openEditTrainingDialog = (training: typeof trainingContents[0]) => {
    setTrainingSource(training.source);
    setTrainingTitle(training.title);
    setTrainingContent(training.content);
    setEditingTrainingId(training.id);
    setTrainingDialogOpen(true);
  };

  const handleSaveTraining = () => {
    if (!trainingTitle.trim() || !trainingContent.trim()) {
      toast({
        title: "Missing information",
        description: "Please provide both a title and content for the training.",
        variant: "destructive",
        duration: 3000,
      });
      return;
    }

    if (editingTrainingId) {
      // Update existing training
      setTrainingContents(prevContents => 
        prevContents.map(item => 
          item.id === editingTrainingId 
            ? { ...item, title: trainingTitle, content: trainingContent } 
            : item
        )
      );
      toast({
        title: "Training updated",
        description: "Your training content has been updated successfully.",
        duration: 3000,
      });
    } else {
      // Add new training
      setTrainingContents(prevContents => [
        ...prevContents,
        {
          id: `training-${Date.now()}`,
          title: trainingTitle,
          content: trainingContent,
          source: trainingSource,
          date: new Date().toLocaleDateString()
        }
      ]);
      toast({
        title: "Training added",
        description: "Your training content has been added successfully.",
        duration: 3000,
      });
    }

    setTrainingDialogOpen(false);
  };

  const handleDeleteTraining = (id: string) => {
    setTrainingContents(prevContents => prevContents.filter(item => item.id !== id));
    toast({
      title: "Training deleted",
      description: "Your training content has been deleted.",
      duration: 3000,
    });
  };

  const extractContentFromSummary = () => {
    // This would be more sophisticated in a real app, for now just pre-fill with sample
    setTrainingTitle("Elevator Safety Requirements");
    setTrainingContent("Building owners and property managers must adhere to specific requirements for elevator safety. The current certificate holder is responsible for registering elevators and updating information regardless of ownership changes. Certificate holders must report accidents involving personal injury or elevator damage within 48 hours.");
  };
  
  const extractContentFromCommentary = () => {
    // This would be more sophisticated in a real app, for now just pre-fill with sample
    setTrainingTitle("Expert Analysis on Rule Impact");
    setTrainingContent("The updated elevator rules represent a significant modernization of Michigan's safety standards. By adopting the latest ASME and ANSI codes, Michigan has aligned with best practices in the industry. Building owners should pay particular attention to the new accident reporting requirements and certificate holder responsibilities.");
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
        
        {/* Right panel - Rule content */}
        <div className="w-full md:w-1/2 border rounded-lg bg-card overflow-hidden flex flex-col">
          <Tabs defaultValue="summary" className="h-full flex flex-col">
            <TabsList className="w-full grid grid-cols-4 h-auto p-0 bg-transparent border-b rounded-none">
              <TabsTrigger value="summary" className="rounded-none border-b-2 data-[state=active]:border-primary py-3">
                Rule Summary
              </TabsTrigger>
              <TabsTrigger value="timeline" className="rounded-none border-b-2 data-[state=active]:border-primary py-3">
                Timeline
              </TabsTrigger>
              <TabsTrigger value="commentary" className="rounded-none border-b-2 data-[state=active]:border-primary py-3">
                AI Commentary
              </TabsTrigger>
              <TabsTrigger value="training" className="rounded-none border-b-2 data-[state=active]:border-primary py-3">
                Training
              </TabsTrigger>
            </TabsList>
            
            <div className="flex-1 overflow-auto">
              <TabsContent value="summary" className="p-6 space-y-4 h-full m-0">
                {currentRegulation && (
                  <>
                    {/* Modified section: Title and buttons on the same line */}
                    <div className="flex justify-between items-center mb-4">
                      <div className="flex flex-col">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-medium text-muted-foreground">{currentRegulation.regulationId}</span>
                          <h3 className="text-lg font-medium">{currentRegulation.title}</h3>
                        </div>
                        
                        <div className="text-sm text-muted-foreground">
                          {currentRegulation.department} - {currentRegulation.division}
                        </div>
                      </div>
                      
                      <div className="flex space-x-2 ml-4">
                        <Button variant="ghost" onClick={handleLike} className={liked ? "text-green-600" : ""}>
                          <ThumbsUp className={`h-4 w-4 ${liked ? "fill-green-600" : ""}`} />
                        </Button>
                        <Button 
                          variant="ghost" 
                          onClick={handleDislike} 
                          className={disliked ? "text-red-600" : ""}>
                          <ThumbsDown className={`h-4 w-4 ${disliked ? "fill-red-600" : ""}`} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openAddTrainingDialog("summary")}
                          title="Save to training"
                        >
                          <PlusCircle className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    
                    {/* Content in its own full-width div */}
                    <div className="w-full space-y-4">
                      <div className="text-sm space-y-4">
                        <p>The Michigan Bureau of Construction Codes updated the elevator rules, which became effective on June 27, 2023 (Rule Set #2019-138 LR). These rules establish minimum safety requirements for elevator inspection, construction, installation, alteration, maintenance, repair, and operation across Michigan.</p>
                        
                        <div>
                          <h4 className="font-medium mb-2">Updated Code Adoption:</h4>
                          <p>The 2023 rules update incorporates several new standards, including:</p>
                          <ul className="list-disc pl-6 space-y-1 mt-2">
                            <li>ASME A17.1 2016 Safety Code for Elevators and Escalators</li>
                            <li>ASME A17.2 2017 Guide for Inspection of Elevators, Escalators, and Moving Walks</li>
                            <li>ASME 17.3-2017 Safety Code for Existing Elevators and Escalators</li>
                            <li>ASME A17.6-2017 Standard for Elevator Suspension, Compensation and Governor Systems</li>
                            <li>ASME A18.1-2017 Safety Code for Platform Lifts and Stairway Chairlifts</li>
                            <li>ASME A90.1-2009 Safety Standard for Belt Manlifts</li>
                            <li>ANSI A10.4-2016 Safety Requirements for Personnel Hoists</li>
                          </ul>
                        </div>
                        
                        <div>
                          <h4 className="font-medium mb-2">Ownership Responsibilities:</h4>
                          <ul className="list-disc pl-6 space-y-1">
                            <li>Building owners and property managers must adhere to specific requirements for elevator safety</li>
                            <li>The current certificate holder is responsible for registering elevators and updating information regardless of ownership changes</li>
                            <li>Certificate holders must report accidents involving personal injury or elevator damage within 48 hours</li>
                          </ul>
                        </div>
                      </div>
                      
                      <div>
                        <h3 className="text-md font-medium mb-2">Permit Requirements:</h3>
                        <ul className="list-disc pl-6 space-y-1">
                          <li>Licensed elevator contractors must obtain permits before installation or alteration of any elevating device</li>
                          <li>Detailed plans and specifications must be submitted in triplicate and approved before permits are issued</li>
                        </ul>
                      </div>
                      
                      <div className="mt-6 text-sm text-muted-foreground">
                        Source: <a href="https://ars.apps.lara.state.mi.us/" target="_blank" rel="noopener noreferrer" className="hover:underline">https://ars.apps.lara.state.mi.us/</a>
                      </div>
                      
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
                      
                      <Button variant="outline" className="mt-2">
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
                    </div>
                  </>
                )}
              </TabsContent>
              
              <TabsContent value="timeline" className="p-6 h-full m-0 overflow-auto">
                <h2 className="text-xl font-medium mb-4">Timeline</h2>
                <div className="space-y-6">
                  {timeline.map((item, index) => (
                    <div key={index} className="relative pl-8 pb-1">
                      {/* Timeline connector line */}
                      {index < timeline.length - 1 && (
                        <div className="absolute left-[0.625rem] top-[1.5rem] bottom-0 w-[1px] bg-primary/30" />
                      )}
                      
                      {/* Timeline marker dot */}
                      <div className="absolute left-0 top-1.5">
                        <Circle className="h-3 w-3 fill-primary stroke-primary" />
                      </div>
                      
                      {/* Timeline content */}
                      <div>
                        <div className="font-medium text-base">{item.stage}</div>
                        <div className="text-sm text-muted-foreground mb-1">{item.date}</div>
                        <p className="text-sm">{item.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </TabsContent>
              
              <TabsContent value="commentary" className="divide-y h-full m-0 overflow-auto">
                {/* AI Commentary */}
                <div className="p-6">
                  <div className="flex justify-between items-center mb-3">
                    <div>
                      <h3 className="font-medium">Elevator Safety Expert</h3>
                      <div className="flex items-center space-x-3 text-sm">
                        <span className="bg-secondary text-secondary-foreground px-2 py-0.5 rounded">Industry Impact</span>
                        <span className="text-muted-foreground">May 4, 2025</span>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <Button variant="ghost" size="sm">
                        <ThumbsUp className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm">
                        <ThumbsDown className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openAddTrainingDialog("commentary")}
                        title="Save to training"
                      >
                        <PlusCircle className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="w-full">
                    <p className="mb-4">The updated elevator rules represent a significant modernization of Michigan's safety standards. By adopting the latest ASME and ANSI codes, Michigan has aligned with best practices in the industry. Building owners should pay particular attention to the new accident reporting requirements and certificate holder responsibilities.</p>
                    <p>For citizens, these rules ensure greater safety in public and private buildings with elevating devices. The comprehensive adoption of multiple technical standards demonstrates Michigan's commitment to a holistic approach to elevator safety.</p>
                  </div>
                </div>
                
                <div className="p-6">
                  <div className="flex justify-between items-center mb-3">
                    <div>
                      <h3 className="font-medium">Regulatory Compliance Analyst</h3>
                      <div className="flex items-center space-x-3 text-sm">
                        <span className="bg-secondary text-secondary-foreground px-2 py-0.5 rounded">Compliance</span>
                        <span className="text-muted-foreground">May 2, 2025</span>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <Button variant="ghost" size="sm">
                        <ThumbsUp className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm">
                        <ThumbsDown className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openAddTrainingDialog("commentary")}
                        title="Save to training"
                      >
                        <PlusCircle className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="w-full">
                    <p className="mb-4">These regulations place significant new responsibilities on building owners and property managers. The requirement to report accidents within 48 hours is particularly notable, as it's a shorter timeframe than previous requirements.</p>
                    <p>Product acknowledgment processes for manufacturers have also been streamlined, which should help reduce regulatory burden while maintaining safety standards. Organizations should review the exemptions and amendments to understand which aspects of the ASME and ANSI codes have been modified for Michigan-specific applications.</p>
                  </div>
                </div>
                
                <div className="p-6">
                  <div className="flex justify-between items-center mb-3">
                    <div>
                      <h3 className="font-medium">Building Safety Consultant</h3>
                      <div className="flex items-center space-x-3 text-sm">
                        <span className="bg-secondary text-secondary-foreground px-2 py-0.5 rounded">Implementation</span>
                        <span className="text-muted-foreground">April 30, 2025</span>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <Button variant="ghost" size="sm">
                        <ThumbsUp className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm">
                        <ThumbsDown className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openAddTrainingDialog("commentary")}
                        title="Save to training"
                      >
                        <PlusCircle className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="w-full">
                    <p className="mb-4">The permit requirements highlight Michigan's focus on professional oversight of elevator installations and alterations. Licensed elevator contractors play a crucial role in ensuring safety standards are met from the beginning of any project.</p>
                    <p>Building owners should note that these rules align with three major regulatory frameworks: ASME standards, International Building Code (IBC), and Americans with Disabilities Act (ADA) requirements. This alignment simplifies compliance efforts by harmonizing various code requirements into a single regulatory approach.</p>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="training" className="h-full m-0 overflow-auto">
                <div className="p-6">
                  <div className="flex justify-between items-center mb-6">
                    <h2 className="text-xl font-medium">Training Content</h2>
                    <div className="flex space-x-2">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => openAddTrainingDialog("summary")}
                        className="flex items-center"
                      >
                        <PlusCircle className="h-4 w-4 mr-1" />
                        Add Training
                      </Button>
                    </div>
                  </div>

                  {trainingContents.length === 0 ? (
                    <div className="text-center p-8 border border-dashed rounded-lg">
                      <p className="text-muted-foreground mb-4">
                        No training content yet. Add content from the summary or AI commentary sections.
                      </p>
                      <div className="flex justify-center space-x-4">
                        <Button variant="outline" size="sm" onClick={() => openAddTrainingDialog("summary")}>
                          Add from Summary
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => openAddTrainingDialog("commentary")}>
                          Add from Commentary
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {trainingContents.map((training) => (
                        <div key={training.id} className="border rounded-lg p-4">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <h3 className="font-medium text-lg">{training.title}</h3>
                              <div className="flex items-center space-x-3 text-xs">
                                <span className={cn(
                                  "px-2 py-0.5 rounded",
                                  training.source === "summary" 
                                    ? "bg-blue-100 text-blue-800" 
                                    : "bg-purple-100 text-purple-800"
                                )}>
                                  {training.source === "summary" ? "Rule Summary" : "AI Commentary"}
                                </span>
                                <span className="text-muted-foreground">{training.date}</span>
                              </div>
                            </div>
                            <div className="flex space-x-1">
                              <Button 
                                variant="ghost" 
                                size="sm"
                                onClick={() => openEditTrainingDialog(training)}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                className="text-red-600 hover:text-red-800"
                                onClick={() => handleDeleteTraining(training.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                          <p className="text-sm whitespace-pre-wrap">{training.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </div>
      
      {/* Existing feedback dialog */}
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

      {/* New dialog for training content */}
      <Dialog open={trainingDialogOpen} onOpenChange={setTrainingDialogOpen}>
        <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
            <DialogTitle>
              {editingTrainingId ? "Edit Training Content" : "Add Training Content"}
            </DialogTitle>
            <DialogDescription>
              This content will be available in the training tab for AI agents.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-4 gap-4 items-center">
              <label htmlFor="source" className="text-sm font-medium">
                Source:
              </label>
              <div className="col-span-3">
                <select
                  id="source"
                  value={trainingSource}
                  onChange={(e) => setTrainingSource(e.target.value as "summary" | "commentary")}
                  className="w-full border rounded-md px-3 py-2 text-sm"
                  disabled={!!editingTrainingId}
                >
                  <option value="summary">Rule Summary</option>
                  <option value="commentary">AI Commentary</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-4 items-center">
              <label htmlFor="title" className="text-sm font-medium">
                Title:
              </label>
              <div className="col-span-3">
                <Input
                  id="title"
                  value={trainingTitle}
                  onChange={(e) => setTrainingTitle(e.target.value)}
                  placeholder="Enter a title for this training content"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-4 items-start">
              <label htmlFor="content" className="text-sm font-medium pt-2">
                Content:
              </label>
              <div className="col-span-3">
                <Textarea
                  id="content"
                  value={trainingContent}
                  onChange={(e) => setTrainingContent(e.target.value)}
                  placeholder="Enter the training content..."
                  className="min-h-[200px]"
                />
              </div>
            </div>

            {!editingTrainingId && (
              <div className="flex justify-end space-x-2">
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={trainingSource === "summary" ? extractContentFromSummary : extractContentFromCommentary}
                >
                  Extract from {trainingSource === "summary" ? "Summary" : "Commentary"}
                </Button>
              </div>
            )}
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setTrainingDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveTraining}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
