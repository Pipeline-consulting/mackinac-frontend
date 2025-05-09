
import { useParams, Link } from "react-router-dom";
import { mockRegulationDetail } from "../data/mockData";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { ThumbsUp, ThumbsDown, Bookmark, ArrowLeft } from "lucide-react";
import { useState } from "react";

export default function RegulationDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([
    {
      id: "1",
      content: "Hello! I can help you understand Rule 2019-101 LR about Skilled Trades Regulation. What would you like to know?",
      sender: "agent"
    }
  ]);
  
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
  };
  
  const handleDislike = () => {
    setDisliked(!disliked);
    if (liked) setLiked(false);
  };
  
  const handleSave = () => {
    setSaved(!saved);
  };

  return (
    <div className="p-6">
      <div className="mb-6">
        <Link to="/" className="inline-flex items-center text-sm text-primary hover:underline">
          <ArrowLeft className="h-4 w-4 mr-1" />
          <span>Back</span>
        </Link>
        
        <div className="flex justify-between items-start mt-2">
          <div>
            <div className="text-sm text-muted-foreground">2019-101 LR</div>
            <h1 className="text-2xl font-bold">Skilled Trades Regulation Rules</h1>
          </div>
          <Button variant="outline" onClick={handleSave} className={saved ? "bg-primary/10" : ""}>
            <Bookmark className={`h-4 w-4 mr-2 ${saved ? "fill-primary" : ""}`} />
            Save
          </Button>
        </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2">
          <div className="border rounded-lg bg-card">
            <Tabs defaultValue="summary">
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
              
              <TabsContent value="summary" className="p-6 space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-sm text-muted-foreground">{mockRegulationDetail.reference}</div>
                    <h2 className="text-xl font-medium">{mockRegulationDetail.title}</h2>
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
                
                <p>{mockRegulationDetail.description}</p>
                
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
              </TabsContent>
              
              <TabsContent value="timeline" className="p-6">
                <h2 className="text-xl font-medium mb-4">Timeline</h2>
                <div className="pl-4">
                  {mockRegulationDetail.timeline.map((item, index) => (
                    <div key={index} className="timeline-item">
                      <div className="font-medium">{item.stage} <span className="text-sm text-muted-foreground ml-2">{item.date}</span></div>
                      <p className="text-sm mt-1">{item.description}</p>
                    </div>
                  ))}
                </div>
              </TabsContent>
              
              <TabsContent value="commentary" className="divide-y">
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
            </Tabs>
            
            <div className="p-6 border-t">
              <h2 className="text-xl font-medium mb-4">Additional Sources</h2>
              <div className="space-y-3">
                {mockRegulationDetail.sources.map((source, index) => (
                  <div key={index} className="flex items-center">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-4 w-4 mr-3 text-primary"
                    >
                      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                    </svg>
                    <div className="flex-1">
                      <span className="text-sm text-muted-foreground">{source.type}</span>
                      <div className="text-primary hover:underline cursor-pointer">{source.url}</div>
                    </div>
                  </div>
                ))}
                
                <Button variant="outline" className="w-full mt-2">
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
                    <path d="M5 12h14" />
                    <path d="M12 5v14" />
                  </svg>
                  Add Additional Source
                </Button>
              </div>
            </div>
          </div>
        </div>
        
        <div className="md:col-span-1">
          <div className="border rounded-lg bg-card">
            <div className="p-4 border-b">
              <h2 className="font-medium">Chat with Rule Assistant</h2>
            </div>
            
            <div className="h-[400px] overflow-y-auto p-4 space-y-4">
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
            
            <div className="border-t p-3">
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
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4"
                  >
                    <path d="m22 2-7 20-4-9-9-4Z" />
                    <path d="M22 2 11 13" />
                  </svg>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
