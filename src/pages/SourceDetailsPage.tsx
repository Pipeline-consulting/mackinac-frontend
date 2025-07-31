import { useParams } from "react-router-dom";
import { useState, useEffect } from "react";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Search, FileText, Calendar, Clock, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Source } from "../types";

const agents = [
  {
    id: "1",
    name: "Rules Agent Version 1",
    status: "Active",
  },
  {
    id: "2",
    name: "Rules Agent Version 2",
    status: "Inactive",
  }
];

interface Document {
  id: string;
  title: string;
  bureau?: string;
  start?: string;
  end?: string;
  filename?: string;
  admin_code_file?: string;
  last_updated?: string;
  html_content?: any;
  content?: string;
  url?: string;
  published_date?: string;
  created_at?: string;
  updated_at?: string;
}

export default function SourceDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [source, setSource] = useState<Source | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (id) {
      fetchSourceDetails();
      fetchDocuments();
    }
  }, [id]);

  const fetchSourceDetails = async () => {
    try {
      const response = await fetch(`https://mackinac-research-api-production.up.railway.app/sources/${id}`, {
        headers: {
          'accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      // Transform API data to match our Source interface
      const transformedSource: Source = {
        id: data.id,
        title: data.content?.title || 'Untitled Regulation',
        description: data.content?.bureau || 'Regulatory content',
        url: '', // No URL in this format
        status: 'Active',
        lastSync: data.content?.last_updated || 'Unknown',
        updateFrequency: 'daily'
      };

      setSource(transformedSource);
    } catch (error) {
      console.error('Error fetching source details:', error);
      toast.error('Failed to load source details');
    } finally {
      setLoading(false);
    }
  };

  const fetchDocuments = async (page = 1) => {
    try {
      setDocumentsLoading(true);
      const response = await fetch(`https://mackinac-research-api-production.up.railway.app/sources/${id}/documents?page=${page}&page_size=20`, {
        headers: {
          'accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      // Handle pagination if the API returns it
      if (data.documents) {
        setDocuments(data.documents);
        setTotalPages(data.total_pages || Math.ceil(data.total / 20) || 1);
      } else {
        // If the API returns a flat array
        setDocuments(data);
        setTotalPages(1);
      }
      
      setCurrentPage(page);
    } catch (error) {
      console.error('Error fetching documents:', error);
      toast.error('Failed to load documents');
    } finally {
      setDocumentsLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex justify-center items-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </div>
    );
  }

  if (!source) {
    return <div className="p-6">Source not found</div>;
  }

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">{source.title}</h1>
        <Button>Save Changes</Button>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="border rounded-lg bg-card p-5 h-fit">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-medium">Source Details</h2>
            <StatusBadge status={source.status as any} />
          </div>
          
          <div className="space-y-4">
            <div>
              <label className="text-sm text-muted-foreground">URL</label>
              <div className="mt-1 truncate" title={source.url}>{source.url}</div>
            </div>
            
            <div>
              <label className="text-sm text-muted-foreground">Update Frequency</label>
              <div className="mt-1">{source.updateFrequency}</div>
            </div>
            
            <div>
              <label className="text-sm text-muted-foreground">Last Sync</label>
              <div className="mt-1">2025-05-08 15:30:00</div>
            </div>
          </div>
          
          <div className="mt-6">
            <h3 className="text-md font-medium mb-3">Connected AI Agents</h3>
            <Select defaultValue="1">
              <SelectTrigger>
                <SelectValue placeholder="Select AI agent" />
              </SelectTrigger>
              <SelectContent>
                {agents.map(agent => (
                  <SelectItem key={agent.id} value={agent.id}>
                    {agent.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        
        <div className="border rounded-lg bg-card col-span-2">
          <div className="flex justify-between items-center p-5 border-b">
            <h2 className="text-lg font-medium">Documents</h2>
            <div className="flex space-x-2">
              <Search className="h-5 w-5" />
              <input 
                type="text" 
                placeholder="Search documents..." 
                className="text-sm border rounded px-2 py-1"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          
          <div className="p-0">
            {documentsLoading ? (
              <div className="flex justify-center items-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              </div>
            ) : documents.length === 0 ? (
              <div className="text-center py-12">
                <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-medium mb-2">No documents found</h3>
                <p className="text-muted-foreground">This source doesn't have any documents yet.</p>
              </div>
            ) : (
              <>
                {documents
                  .filter(doc => 
                    doc.title.toLowerCase().includes(search.toLowerCase()) ||
                    (doc.content && doc.content.toLowerCase().includes(search.toLowerCase()))
                  )
                  .map((doc, index) => (
                    <div key={doc.id || index} className="border-b last:border-0 p-4 hover:bg-muted/30">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <h3 className="font-medium mb-2">{doc.title}</h3>
                          {doc.content && (
                            <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                              {doc.content}
                            </p>
                          )}
                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            {doc.published_date && (
                              <div className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                <span>{new Date(doc.published_date).toLocaleDateString()}</span>
                              </div>
                            )}
                            <div className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              <span>{new Date(doc.created_at).toLocaleDateString()}</span>
                            </div>
                          </div>
                        </div>
                        {doc.url && (
                          <Button variant="ghost" size="sm" asChild>
                            <a href={doc.url} target="_blank" rel="noopener noreferrer">
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                
                {totalPages > 1 && (
                  <div className="p-4 border-t">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">
                        Page {currentPage} of {totalPages}
                      </span>
                      <div className="flex gap-2">
                        <Button 
                          variant="outline" 
                          size="sm"
                          disabled={currentPage === 1}
                          onClick={() => fetchDocuments(currentPage - 1)}
                        >
                          Previous
                        </Button>
                        <Button 
                          variant="outline" 
                          size="sm"
                          disabled={currentPage === totalPages}
                          onClick={() => fetchDocuments(currentPage + 1)}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
