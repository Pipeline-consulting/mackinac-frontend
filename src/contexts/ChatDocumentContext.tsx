import { createContext, useContext, ReactNode } from 'react';

interface ChatDocumentContextType {
  openDocument: (docId: string, title?: string) => void;
}

const ChatDocumentContext = createContext<ChatDocumentContextType | null>(null);

export function ChatDocumentProvider({ 
  children, 
  openDocument 
}: { 
  children: ReactNode; 
  openDocument: (docId: string, title?: string) => void;
}) {
  return (
    <ChatDocumentContext.Provider value={{ openDocument }}>
      {children}
    </ChatDocumentContext.Provider>
  );
}

export function useChatDocument() {
  const context = useContext(ChatDocumentContext);
  if (!context) {
    throw new Error('useChatDocument must be used within ChatDocumentProvider');
  }
  return context;
}
