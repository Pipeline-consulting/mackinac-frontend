
import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./ui/command";

export function CommandBar() {
  const [open, setOpen] = React.useState(false);
  const navigate = useNavigate();

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((open) => !open);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const runCommand = React.useCallback((command: () => unknown) => {
    setOpen(false);
    command();
  }, []);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="relative w-full flex items-center rounded-md bg-sidebar-foreground/10 text-sm"
      >
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <input 
          className="w-full pl-9 pr-3 py-2 bg-transparent rounded-md text-sm cursor-pointer"
          placeholder="Search" 
          readOnly
        />
        <kbd className="absolute right-3 top-2.5 pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border border-gray-700 bg-sidebar-foreground/5 px-1.5 font-mono text-[10px] font-medium opacity-70">
          <span className="text-xs">⌘</span>K
        </kbd>
      </button>
      
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Search for anything..." />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          
          <CommandGroup heading="Navigation">
            <CommandItem onSelect={() => runCommand(() => navigate("/"))}>
              <Search className="mr-2 h-4 w-4" />
              <span>Feed</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => navigate("/agents"))}>
              <Search className="mr-2 h-4 w-4" />
              <span>AI Agents</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => navigate("/sources"))}>
              <Search className="mr-2 h-4 w-4" />
              <span>Sources</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => navigate("/history"))}>
              <Search className="mr-2 h-4 w-4" />
              <span>History</span>
            </CommandItem>
          </CommandGroup>
          
          <CommandGroup heading="Account">
            <CommandItem onSelect={() => runCommand(() => navigate("/settings"))}>
              <Search className="mr-2 h-4 w-4" />
              <span>Profile Settings</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
