import { useState, useEffect, useMemo } from 'react';
import { Check, Send, User, Search, X, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: string | null;
  avatar_url: string | null;
}

interface SendNotesViewProps {
  donorName: string;
  answeredCount: number;
  totalQuestions: number;
  onSend: (contactIds: string[]) => void;
  onBack: () => void;
  isSending: boolean;
}

export function SendNotesView({ 
  donorName, 
  answeredCount, 
  totalQuestions,
  onSend,
  onBack,
  isSending
}: SendNotesViewProps) {
  const { user } = useAuth();
  const [selectedContacts, setSelectedContacts] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch team members from profiles table
  useEffect(() => {
    async function fetchTeamMembers() {
      setIsLoading(true);
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, name, email, role, avatar_url')
          .neq('id', user?.id || '') // Exclude current user
          .order('name');

        if (error) throw error;
        setTeamMembers(data || []);
      } catch (error) {
        console.error('Failed to fetch team members:', error);
      } finally {
        setIsLoading(false);
      }
    }

    fetchTeamMembers();
  }, [user?.id]);

  // Filter members based on search
  const filteredMembers = useMemo(() => {
    if (!searchQuery.trim()) return teamMembers;
    
    const query = searchQuery.toLowerCase();
    return teamMembers.filter(member => 
      member.name?.toLowerCase().includes(query) ||
      member.email?.toLowerCase().includes(query) ||
      member.role?.toLowerCase().includes(query)
    );
  }, [teamMembers, searchQuery]);

  const toggleContact = (id: string) => {
    setSelectedContacts(prev => {
      const updated = new Set(prev);
      if (updated.has(id)) {
        updated.delete(id);
      } else {
        updated.add(id);
      }
      return updated;
    });
  };

  const handleSend = () => {
    onSend(Array.from(selectedContacts));
  };

  const getInitials = (name: string | null) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-300">
      {/* Summary header */}
      <Card className="p-4 bg-primary/5 border-primary/20">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-full">
            <Check className="h-5 w-5 text-primary" />
          </div>
          <div>
            <p className="font-medium text-foreground">
              Meeting notes ready for {donorName}
            </p>
            <p className="text-sm text-muted-foreground">
              {answeredCount} of {totalQuestions} questions answered
            </p>
          </div>
        </div>
      </Card>

      {/* Contacts selection */}
      <div>
        <h2 className="text-base font-semibold text-foreground mb-3">
          Send to Team Members
        </h2>
        
        {/* Search input */}
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-9"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Loading state */}
        {isLoading && (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {/* Empty state */}
        {!isLoading && filteredMembers.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            {searchQuery ? (
              <p>No team members found matching "{searchQuery}"</p>
            ) : (
              <p>No team members available</p>
            )}
          </div>
        )}

        {/* Team members list */}
        {!isLoading && filteredMembers.length > 0 && (
          <div className="space-y-2 max-h-[300px] overflow-y-auto">
            {filteredMembers.map((member) => {
              const isSelected = selectedContacts.has(member.id);
              
              return (
                <Card 
                  key={member.id}
                  className={cn(
                    "p-4 cursor-pointer transition-all active:scale-[0.98]",
                    isSelected && "border-primary/50 bg-primary/5"
                  )}
                  onClick={() => toggleContact(member.id)}
                >
                  <div className="flex items-center gap-3">
                    <Checkbox 
                      checked={isSelected}
                      onCheckedChange={() => toggleContact(member.id)}
                      className="pointer-events-none"
                    />
                    <Avatar className="h-10 w-10 shrink-0">
                      <AvatarImage src={member.avatar_url || undefined} />
                      <AvatarFallback className="bg-muted text-muted-foreground text-sm">
                        {getInitials(member.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-foreground">
                        {member.name || 'Unnamed User'}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {member.role && `${member.role} · `}{member.email}
                      </p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected count badge */}
      {selectedContacts.size > 0 && (
        <div className="flex items-center justify-center">
          <span className="text-sm text-muted-foreground">
            {selectedContacts.size} team member{selectedContacts.size === 1 ? '' : 's'} selected
          </span>
        </div>
      )}

      {/* Action buttons */}
      <div className="space-y-3 pt-2">
        <Button 
          onClick={handleSend}
          disabled={selectedContacts.size === 0 || isSending}
          className="w-full h-12 text-base font-medium"
        >
          {isSending ? (
            'Sending...'
          ) : (
            <>
              <Send className="h-4 w-4 mr-2" />
              Send to {selectedContacts.size || 0} {selectedContacts.size === 1 ? 'person' : 'people'}
            </>
          )}
        </Button>
        <Button 
          variant="ghost" 
          onClick={onBack}
          className="w-full"
          disabled={isSending}
        >
          Back to Notes
        </Button>
      </div>
    </div>
  );
}
