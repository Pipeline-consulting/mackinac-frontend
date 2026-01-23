import { useState } from 'react';
import { Check, Send, User } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';

interface Contact {
  id: string;
  name: string;
  email: string;
  role: string;
}

const mockContacts: Contact[] = [
  { id: '1', name: 'Sarah Johnson', email: 'sarah.johnson@foundation.org', role: 'Major Gifts Officer' },
  { id: '2', name: 'Michael Chen', email: 'michael.chen@foundation.org', role: 'Development Director' },
  { id: '3', name: 'Emily Rodriguez', email: 'emily.r@foundation.org', role: 'Campaign Manager' },
  { id: '4', name: 'David Kim', email: 'dkim@foundation.org', role: 'VP of Advancement' },
];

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
  const [selectedContacts, setSelectedContacts] = useState<Set<string>>(new Set());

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
        <div className="space-y-2">
          {mockContacts.map((contact) => {
            const isSelected = selectedContacts.has(contact.id);
            
            return (
              <Card 
                key={contact.id}
                className={cn(
                  "p-4 cursor-pointer transition-all active:scale-[0.98]",
                  isSelected && "border-primary/50 bg-primary/5"
                )}
                onClick={() => toggleContact(contact.id)}
              >
                <div className="flex items-center gap-3">
                  <Checkbox 
                    checked={isSelected}
                    onCheckedChange={() => toggleContact(contact.id)}
                    className="pointer-events-none"
                  />
                  <div className="p-2 bg-muted rounded-full shrink-0">
                    <User className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm text-foreground">
                      {contact.name}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {contact.role} · {contact.email}
                    </p>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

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
