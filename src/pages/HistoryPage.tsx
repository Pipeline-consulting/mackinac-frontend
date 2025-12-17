import { useState, useEffect } from "react";
import { Input } from "../components/ui/input";
import { Search, Trash2, FolderOpen, MoreVertical, Edit2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { useSavedFolders } from "../contexts/SavedFoldersContext";
import { mockRegulations } from "../data/mockData";
import { Button } from "../components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "../components/ui/dropdown-menu";
import { format } from "date-fns";

interface ConversationHistoryItem {
  id: string;
  external_conversation_id: string;
  title: string;
  updated_at: string;
  message_count: number | null;
}

export default function HistoryPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [historyItems, setHistoryItems] = useState<ConversationHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [savedSearch, setSavedSearch] = useState("");
  const { folders, deleteFolder, renameFolder } = useSavedFolders();

  // Fetch conversations from database
  useEffect(() => {
    const fetchConversations = async () => {
      if (!user?.id) return;
      
      setIsLoading(true);
      try {
        const { data, error } = await supabase
          .from('agent_conversations')
          .select('id, external_conversation_id, title, updated_at, message_count')
          .eq('user_id', user.id)
          .order('updated_at', { ascending: false });
        
        if (error) {
          console.error('Error fetching conversations:', error);
          toast.error('Failed to load conversation history');
        } else if (data) {
          setHistoryItems(data.filter(item => item.external_conversation_id));
        }
      } catch (error) {
        console.error('Error fetching conversations:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchConversations();
  }, [user?.id]);

  const filteredItems = historyItems.filter(item => 
    item.title.toLowerCase().includes(search.toLowerCase())
  );
  
  const handleDelete = async (id: string, externalId: string, event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    
    try {
      const { error } = await supabase
        .from('agent_conversations')
        .delete()
        .eq('id', id);
      
      if (error) {
        toast.error('Failed to delete conversation');
        return;
      }
      
      setHistoryItems(prev => prev.filter(item => item.id !== id));
      toast.success("Conversation removed from history");
    } catch (error) {
      console.error('Error deleting conversation:', error);
      toast.error('Failed to delete conversation');
    }
  };

  const handleDeleteFolder = (folderId: string) => {
    if (folderId === "general") {
      toast.error("Cannot delete the General folder");
      return;
    }
    deleteFolder(folderId);
    toast.success("Folder deleted");
  };

  const handleRenameFolder = (folderId: string, newName: string) => {
    renameFolder(folderId, newName);
    toast.success("Folder renamed");
  };

  // Get saved regulations with their details
  const getSavedRegulations = () => {
    const allSavedRegulations: Array<{
      regulation: any;
      folder: any;
    }> = [];

    folders.forEach(folder => {
      folder.regulationIds.forEach(regId => {
        const regulation = mockRegulations.find(reg => reg.id === regId);
        if (regulation) {
          allSavedRegulations.push({ regulation, folder });
        }
      });
    });

    return allSavedRegulations.filter(item => 
      item.regulation.title.toLowerCase().includes(savedSearch.toLowerCase()) ||
      item.regulation.regulationId.toLowerCase().includes(savedSearch.toLowerCase()) ||
      item.folder.name.toLowerCase().includes(savedSearch.toLowerCase())
    );
  };

  const savedRegulations = getSavedRegulations();

  const formatDate = (dateString: string) => {
    try {
      return format(new Date(dateString), 'MMM d, yyyy h:mm a');
    } catch {
      return dateString;
    }
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">History</h1>
      </div>
      
      <Tabs defaultValue="history" className="w-full">
        <div className="flex justify-between items-center mb-6">
          <TabsList className="grid grid-cols-2">
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="saved">Saved</TabsTrigger>
          </TabsList>
          
          <div className="relative w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input 
              placeholder="Search..." 
              className="pl-9 bg-white" 
              value={search} 
              onChange={e => setSearch(e.target.value)} 
            />
          </div>
        </div>
        
        <TabsContent value="history">
          <div className="space-y-2">
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">
                Loading conversations...
              </div>
            ) : (
              <>
                {filteredItems.map(item => (
                  <Link 
                    to={`/chat?conversation=${item.external_conversation_id}`} 
                    key={item.id} 
                    className="block"
                  >
                    <div className="border rounded-lg px-5 py-3 hover:shadow-md transition-shadow bg-card flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <h3 className="text-md font-medium">{item.title}</h3>
                        <span className="text-sm text-muted-foreground">
                          {formatDate(item.updated_at)}
                        </span>
                        {item.message_count !== null && item.message_count > 0 && (
                          <div className="bg-secondary h-6 rounded-full flex items-center justify-center text-xs font-medium px-3">
                            {item.message_count} messages
                          </div>
                        )}
                      </div>
                      
                      <button 
                        onClick={(e) => handleDelete(item.id, item.external_conversation_id, e)} 
                        className="p-2 rounded-full hover:bg-muted text-muted-foreground hover:text-destructive transition-colors"
                        aria-label="Delete history item"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </Link>
                ))}

                {filteredItems.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground">
                    No conversations found
                  </div>
                )}
              </>
            )}
          </div>
        </TabsContent>
        
        <TabsContent value="saved">
          <div className="space-y-6">
            {folders.map(folder => {
              const folderRegulations = folder.regulationIds
                .map(regId => mockRegulations.find(reg => reg.id === regId))
                .filter(Boolean)
                .filter(reg => 
                  reg.title.toLowerCase().includes(savedSearch.toLowerCase()) ||
                  reg.regulationId.toLowerCase().includes(savedSearch.toLowerCase())
                );

              if (savedSearch && folderRegulations.length === 0) return null;

              return (
                <div key={folder.id} className="border rounded-lg bg-card">
                  <div className="flex items-center justify-between p-4 border-b">
                    <div className="flex items-center gap-3">
                      <FolderOpen className="h-5 w-5 text-primary" />
                      <div>
                        <h3 className="font-medium">{folder.name}</h3>
                        <p className="text-sm text-muted-foreground">
                          {folder.regulationIds.length} regulations
                        </p>
                      </div>
                    </div>
                    
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem 
                          onClick={() => {
                            const newName = prompt("Enter new folder name:", folder.name);
                            if (newName && newName.trim()) {
                              handleRenameFolder(folder.id, newName.trim());
                            }
                          }}
                        >
                          <Edit2 className="h-4 w-4 mr-2" />
                          Rename
                        </DropdownMenuItem>
                        {folder.id !== "general" && (
                          <DropdownMenuItem 
                            onClick={() => handleDeleteFolder(folder.id)}
                            className="text-destructive"
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  
                  <div className="p-4 space-y-2">
                    {folderRegulations.map(regulation => (
                      <Link 
                        key={regulation.id} 
                        to={`/regulation/${regulation.id}?from=history&tab=original`}
                        className="block p-3 rounded-md border hover:bg-accent/50 transition-colors"
                      >
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="text-sm text-muted-foreground">{regulation.regulationId}</div>
                            <h4 className="font-medium">{regulation.title}</h4>
                            <div className="text-sm text-muted-foreground mt-1">
                              {regulation.department}
                            </div>
                          </div>
                        </div>
                      </Link>
                    ))}
                    
                    {folder.regulationIds.length === 0 && (
                      <div className="text-center py-4 text-muted-foreground text-sm">
                        No regulations in this folder
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {folders.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                No saved regulations found
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
