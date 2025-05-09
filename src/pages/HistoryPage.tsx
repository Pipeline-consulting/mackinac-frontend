
import { useState } from "react";
import { mockHistoryItems } from "../data/mockData";
import { Input } from "../components/ui/input";
import { Search, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

export default function HistoryPage() {
  const [search, setSearch] = useState("");
  const [historyItems, setHistoryItems] = useState(mockHistoryItems);

  const filteredItems = historyItems.filter(item => item.title.toLowerCase().includes(search.toLowerCase()));
  
  const handleDelete = (id: string, event: React.MouseEvent) => {
    event.preventDefault(); // Prevent navigation to detail page
    event.stopPropagation(); // Stop event bubbling
    
    // Remove the item from the list
    setHistoryItems(prev => prev.filter(item => item.id !== id));
    
    // Show confirmation toast
    toast.success("Conversation removed from history");
  };

  return <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">History</h1>
        <div className="relative w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search conversations..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
      </div>
      
      <div className="space-y-2">
        {filteredItems.map(item => (
          <Link to={`/regulation/${item.id}`} key={item.id} className="block">
            <div className="border rounded-lg px-5 py-3 hover:shadow-md transition-shadow bg-card flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h3 className="text-md font-medium">{item.title}</h3>
                <span className="text-sm text-muted-foreground">
                  Last updated: {item.lastUpdated}
                </span>
                <div className="bg-secondary h-6 rounded-full flex items-center justify-center text-xs font-medium px-3">
                  {item.messageCount} messages
                </div>
              </div>
              
              <button 
                onClick={(e) => handleDelete(item.id, e)} 
                className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-muted-foreground hover:text-destructive transition-colors"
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
      </div>
    </div>;
}
