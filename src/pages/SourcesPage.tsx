
import { useState, useEffect } from "react";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Search, Plus, Database, BookOpen, BarChart, Link2, Clock, Loader } from "lucide-react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Progress } from "../components/ui/progress";
import { toast } from "sonner";
import { Source } from "../types";

export default function SourcesPage() {
  const [search, setSearch] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisComplete, setAnalysisComplete] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [detectedFields, setDetectedFields] = useState<{name: string, type: string}[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(true);
  const [updateFrequency, setUpdateFrequency] = useState("1hour");
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    fetchSources();
  }, []);

  const fetchSources = async () => {
    try {
      setLoading(true);
      const response = await fetch('https://mackinac-research-api-production.up.railway.app/sources', {
        headers: {
          'accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      // Transform API data to match our Source interface
      const transformedSources: Source[] = data.sources.map((source: any) => ({
        id: source.id,
        title: source.name,
        description: source.description,
        url: source.url,
        status: 'Active', // Default status since API doesn't provide it
        lastSync: 'Unknown', // Default since API doesn't provide sync info
        updateFrequency: 'daily' // Default frequency
      }));

      setSources(transformedSources);
    } catch (error) {
      console.error('Error fetching sources:', error);
      toast('Failed to load sources', {
        description: 'Please try again later.'
      });
    } finally {
      setLoading(false);
    }
  };

  const filteredSources = sources.filter(source => source.title.toLowerCase().includes(search.toLowerCase()));
  
  const handleAnalyze = () => {
    if (!sourceUrl) return;
    
    setAnalyzing(true);
    setAnalysisProgress(0);
    setDetectedFields([]);
    
    // Simulate analysis progress
    const interval = setInterval(() => {
      setAnalysisProgress(prev => {
        const newProgress = prev + Math.random() * 15;
        
        if (newProgress >= 100) {
          clearInterval(interval);
          setTimeout(() => {
            setAnalyzing(false);
            setAnalysisComplete(true);
            
            // Simulate detected fields based on URL
            if (sourceUrl.includes("lara.state.mi.us")) {
              setDetectedFields([
                { name: "Title", type: "String" },
                { name: "DocumentID", type: "String" },
                { name: "Date", type: "DateTime" },
                { name: "Status", type: "Enum" },
                { name: "Content", type: "Text" },
                { name: "Agency", type: "String" },
                { name: "RuleNumber", type: "String" },
                { name: "FilingDate", type: "Date" }
              ]);
            } else {
              setDetectedFields([
                { name: "Title", type: "String" },
                { name: "Date", type: "DateTime" },
                { name: "Status", type: "Enum" },
                { name: "Content", type: "Text" }
              ]);
            }
          }, 500);
          return 100;
        }
        
        return newProgress;
      });
    }, 200);
    
    return () => clearInterval(interval);
  };
  
  const resetAnalysis = () => {
    setSourceUrl("");
    setSourceTitle("");
    setAnalyzing(false);
    setAnalysisComplete(false);
    setAnalysisProgress(0);
    setDetectedFields([]);
    setUpdateFrequency("1hour");
  };

  const handleCreateSource = () => {
    if (!sourceTitle || !sourceUrl || !analysisComplete) return;
    
    // Create a new source with the entered information
    const newSource: Source = {
      id: `src-${Date.now()}`,
      title: sourceTitle,
      description: `Data source for ${sourceTitle}`,
      url: sourceUrl,
      status: "Active",
      lastSync: "Just now",
      updateFrequency: updateFrequency
    };
    
    // Add the new source to the sources list
    setSources(prev => [newSource, ...prev]);
    
    // Show a success toast
    toast.success(`${sourceTitle} has been added to your sources.`);
    
    // Close the dialog and reset form
    setDialogOpen(false);
    resetAnalysis();
  };

  return <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Sources</h1>
        <div className="flex space-x-3">
          <div className="relative w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search sources..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={() => resetAnalysis()}>
                <Plus className="h-4 w-4 mr-2" />
                Add Source
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[600px]">
              <DialogHeader>
                <DialogTitle>New Data Source Setup</DialogTitle>
                <DialogDescription>
                  Enter the source details to begin analysis and configuration.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-5 py-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Source Title</label>
                  <Input 
                    placeholder="Enter source title" 
                    value={sourceTitle}
                    onChange={e => setSourceTitle(e.target.value)}
                  />
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium">Source URL</label>
                  <div className="flex gap-2">
                    <Input 
                      placeholder="https://" 
                      value={sourceUrl}
                      onChange={e => setSourceUrl(e.target.value)}
                      disabled={analyzing || analysisComplete}
                    />
                    {!analysisComplete && (
                      <Button 
                        onClick={handleAnalyze} 
                        disabled={!sourceUrl || analyzing}
                        className="whitespace-nowrap"
                      >
                        {analyzing ? (
                          <>
                            <Loader className="h-4 w-4 mr-2 animate-spin" />
                            Analyzing...
                          </>
                        ) : (
                          "Analyze"
                        )}
                      </Button>
                    )}
                  </div>
                </div>
                
                {analyzing && (
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>Analyzing website structure...</span>
                      <span>{Math.round(analysisProgress)}%</span>
                    </div>
                    <Progress value={analysisProgress} className="h-2" />
                  </div>
                )}
                
                {analysisComplete && (
                  <>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Update Frequency</label>
                      <Select value={updateFrequency} onValueChange={setUpdateFrequency}>
                        <SelectTrigger>
                          <SelectValue placeholder="Every 15 minutes" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="15min">Every 15 minutes</SelectItem>
                          <SelectItem value="30min">Every 30 minutes</SelectItem>
                          <SelectItem value="1hour">Every hour</SelectItem>
                          <SelectItem value="3hours">Every 3 hours</SelectItem>
                          <SelectItem value="6hours">Every 6 hours</SelectItem>
                          <SelectItem value="12hours">Every 12 hours</SelectItem>
                          <SelectItem value="daily">Daily</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <label className="text-sm font-medium">Data Structure Analysis</label>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 px-2 text-xs"
                          onClick={() => {
                            setAnalyzing(true);
                            setAnalysisComplete(false);
                            setAnalysisProgress(0);
                            setTimeout(() => handleAnalyze(), 100);
                          }}
                        >
                          <span className="mr-1">↻</span> Reanalyze
                        </Button>
                      </div>
                      
                      <div className="border rounded-md">
                        <div className="p-3 border-b font-medium text-sm">Detected Fields</div>
                        <div className="divide-y max-h-64 overflow-y-auto">
                          {detectedFields.map((field, index) => (
                            <div key={index} className="flex justify-between items-center p-3">
                              <span>{field.name}</span>
                              <span className="text-xs bg-mine-shaft-100 px-2 py-1 rounded">{field.type}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button 
                  disabled={!analysisComplete || !sourceTitle} 
                  onClick={handleCreateSource}
                >
                  Create Source
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
      
      {loading ? (
        <div className="flex justify-center items-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSources.length === 0 ? (
            <div className="text-center py-12">
              <Database className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No sources found</h3>
              <p className="text-muted-foreground">No sources match your search criteria.</p>
            </div>
          ) : (
            filteredSources.map(source => (
              <Link to={`/sources/${source.id}`} key={source.id}>
                <div className="border rounded-lg p-5 hover:shadow-md transition-shadow bg-card my-[14px]">
                  <div className="flex items-start">
                    <div className="p-2 rounded bg-primary/10 text-primary mr-4">
                      {getSourceIcon(source.title)}
                    </div>
                    
                    <div className="flex-1">
                      <div className="flex justify-between">
                        <h3 className="text-lg font-medium">{source.title}</h3>
                        <StatusBadge status={source.status as any} />
                      </div>
                      <p className="text-muted-foreground mt-1">{source.description}</p>
                      
                      <div className="mt-4 flex items-center text-sm text-muted-foreground">
                        <Clock className="h-4 w-4 mr-1" />
                        <span>Last sync: {source.lastSync}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      )}
    </div>;
}
function getSourceIcon(title: string) {
  if (title.includes("Database") || title.includes("Registry")) {
    return <Database className="h-5 w-5" />;
  } else if (title.includes("Court") || title.includes("Legal")) {
    return <BookOpen className="h-5 w-5" />;
  } else if (title.includes("Economic") || title.includes("Data")) {
    return <BarChart className="h-5 w-5" />;
  } else {
    return <Link2 className="h-5 w-5" />;
  }
}
