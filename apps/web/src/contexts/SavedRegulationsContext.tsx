
import { createContext, useContext, ReactNode } from "react";
import { useSavedFolders } from "./SavedFoldersContext";

interface SavedRegulationsContextType {
  savedRegulations: string[];
  toggleSavedRegulation: (id: string) => void;
  isSaved: (id: string) => boolean;
}

const SavedRegulationsContext = createContext<SavedRegulationsContextType | undefined>(undefined);

export const SavedRegulationsProvider = ({ children }: { children: ReactNode }) => {
  const { folders, getRegulationFolder, removeRegulationFromFolder } = useSavedFolders();

  // Get all saved regulation IDs from all folders
  const savedRegulations = folders.flatMap(folder => folder.regulationIds);

  const toggleSavedRegulation = (id: string) => {
    const currentFolder = getRegulationFolder(id);
    if (currentFolder) {
      // If regulation is saved, remove it from its current folder
      removeRegulationFromFolder(id, currentFolder.id);
    }
    // If not saved, the save dialog will handle adding it to a folder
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
