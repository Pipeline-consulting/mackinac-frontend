
import { useState } from "react";
import { mockHistoryItems } from "../data/mockData";
import { Input } from "../components/ui/input";
import { Search } from "lucide-react";
import { Link } from "react-router-dom";

export default function HistoryPage() {
  const [search, setSearch] = useState("");
  
  const filteredItems = mockHistoryItems.filter(item =>
    item.title.toLowerCase().includes(search.toLowerCase())
  );
  
  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">History</h1>
        <div className="relative w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search conversations..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      
      <div className="space-y-4">
        {filteredItems.map(item => (
          <Link to={`/regulation/${item.id}`} key={item.id}>
            <div className="border rounded-lg p-5 hover:shadow-md transition-shadow bg-card">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-lg font-medium">{item.title}</h3>
                  <div className="text-sm text-muted-foreground mt-1">
                    Last updated: {item.lastUpdated}
                  </div>
                </div>
                
                <div className="bg-secondary min-w-[40px] h-7 rounded-full flex items-center justify-center text-sm font-medium">
                  {item.messageCount} messages
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
