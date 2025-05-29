
import { createContext, useContext, useState, ReactNode, useEffect } from "react";

export interface SavedFolder {
  id: string;
  name: string;
  createdAt: string;
  regulationIds: string[];
}

interface SavedFoldersContextType {
  folders: SavedFolder[];
  createFolder: (name: string) => string;
  addRegulationToFolder: (regulationId: string, folderId: string) => void;
  removeRegulationFromFolder: (regulationId: string, folderId: string) => void;
  deleteFolder: (folderId: string) => void;
  renameFolder: (folderId: string, newName: string) => void;
  moveRegulation: (regulationId: string, fromFolderId: string, toFolderId: string) => void;
  getRegulationFolder: (regulationId: string) => SavedFolder | null;
  getFolderById: (folderId: string) => SavedFolder | null;
}

const SavedFoldersContext = createContext<SavedFoldersContextType | undefined>(undefined);

export const SavedFoldersProvider = ({ children }: { children: ReactNode }) => {
  const [folders, setFolders] = useState<SavedFolder[]>(() => {
    const stored = localStorage.getItem("savedFolders");
    if (stored) {
      return JSON.parse(stored);
    }
    
    // Create default "General" folder and migrate existing saved regulations
    const existingSaved = localStorage.getItem("savedRegulations");
    const existingIds = existingSaved ? JSON.parse(existingSaved) : [];
    
    return [{
      id: "general",
      name: "General",
      createdAt: new Date().toISOString(),
      regulationIds: existingIds
    }];
  });

  useEffect(() => {
    localStorage.setItem("savedFolders", JSON.stringify(folders));
  }, [folders]);

  const createFolder = (name: string): string => {
    const newFolder: SavedFolder = {
      id: `folder-${Date.now()}`,
      name,
      createdAt: new Date().toISOString(),
      regulationIds: []
    };
    
    setFolders(prev => [...prev, newFolder]);
    return newFolder.id;
  };

  const addRegulationToFolder = (regulationId: string, folderId: string) => {
    setFolders(prev => prev.map(folder => 
      folder.id === folderId 
        ? { ...folder, regulationIds: [...new Set([...folder.regulationIds, regulationId])] }
        : folder
    ));
  };

  const removeRegulationFromFolder = (regulationId: string, folderId: string) => {
    setFolders(prev => prev.map(folder => 
      folder.id === folderId 
        ? { ...folder, regulationIds: folder.regulationIds.filter(id => id !== regulationId) }
        : folder
    ));
  };

  const deleteFolder = (folderId: string) => {
    if (folderId === "general") return; // Cannot delete general folder
    setFolders(prev => prev.filter(folder => folder.id !== folderId));
  };

  const renameFolder = (folderId: string, newName: string) => {
    setFolders(prev => prev.map(folder => 
      folder.id === folderId ? { ...folder, name: newName } : folder
    ));
  };

  const moveRegulation = (regulationId: string, fromFolderId: string, toFolderId: string) => {
    removeRegulationFromFolder(regulationId, fromFolderId);
    addRegulationToFolder(regulationId, toFolderId);
  };

  const getRegulationFolder = (regulationId: string): SavedFolder | null => {
    return folders.find(folder => folder.regulationIds.includes(regulationId)) || null;
  };

  const getFolderById = (folderId: string): SavedFolder | null => {
    return folders.find(folder => folder.id === folderId) || null;
  };

  return (
    <SavedFoldersContext.Provider value={{
      folders,
      createFolder,
      addRegulationToFolder,
      removeRegulationFromFolder,
      deleteFolder,
      renameFolder,
      moveRegulation,
      getRegulationFolder,
      getFolderById
    }}>
      {children}
    </SavedFoldersContext.Provider>
  );
};

export const useSavedFolders = () => {
  const context = useContext(SavedFoldersContext);
  if (context === undefined) {
    throw new Error("useSavedFolders must be used within a SavedFoldersProvider");
  }
  return context;
};
