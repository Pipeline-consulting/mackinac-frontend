
import { createContext, useContext, useState, ReactNode, useEffect } from "react";

interface SavedRegulationsContextType {
  savedRegulations: string[];
  toggleSavedRegulation: (id: string) => void;
  isSaved: (id: string) => boolean;
}

const SavedRegulationsContext = createContext<SavedRegulationsContextType | undefined>(undefined);

export const SavedRegulationsProvider = ({ children }: { children: ReactNode }) => {
  // Load saved regulations from localStorage on component mount
  const [savedRegulations, setSavedRegulations] = useState<string[]>(() => {
    const stored = localStorage.getItem("savedRegulations");
    return stored ? JSON.parse(stored) : [];
  });

  // Save to localStorage whenever the savedRegulations state changes
  useEffect(() => {
    localStorage.setItem("savedRegulations", JSON.stringify(savedRegulations));
  }, [savedRegulations]);

  const toggleSavedRegulation = (id: string) => {
    setSavedRegulations(prev => 
      prev.includes(id) 
        ? prev.filter(regId => regId !== id) 
        : [...prev, id]
    );
  };

  const isSaved = (id: string) => {
    return savedRegulations.includes(id);
  };

  return (
    <SavedRegulationsContext.Provider value={{ savedRegulations, toggleSavedRegulation, isSaved }}>
      {children}
    </SavedRegulationsContext.Provider>
  );
};

export const useSavedRegulations = () => {
  const context = useContext(SavedRegulationsContext);
  if (context === undefined) {
    throw new Error("useSavedRegulations must be used within a SavedRegulationsProvider");
  }
  return context;
};
