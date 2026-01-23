import { createContext, useContext, useState, ReactNode, useEffect } from "react";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

export interface DocumentVersion {
  id: string;
  versionNumber: number;
  content: string;
  changeDescription: string;
  createdAt: string;
}

export interface ProjectDocument {
  id: string;
  projectId: string;
  title: string;
  description: string;
  content: string;
  status: "draft" | "generating" | "complete";
  wordCount: number;
  chatMessages: ChatMessage[];
  versions: DocumentVersion[];
  currentVersionIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface LinkedDocument {
  id: string;
  projectId: string;
  docId: string;
  sourceId: string;
  sourceType: 'mcl' | 'mac';
  title: string;
  sectionNumber?: string;
  ruleStart?: string;
  ruleEnd?: string;
  description: string;
  linkedAt: string;
}

export interface ProjectLink {
  id: string;
  projectId: string;
  url: string;
  title: string;
  archiveId?: string;
  archiveStatus?: 'pending' | 'success' | 'failed';
  addedAt: string;
}

export interface ProjectNote {
  id: string;
  projectId: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

interface ProjectsContextType {
  projects: Project[];
  documents: ProjectDocument[];
  linkedDocuments: LinkedDocument[];
  projectLinks: ProjectLink[];
  projectNotes: ProjectNote[];
  createProject: (title: string, description: string) => string;
  updateProject: (id: string, updates: Partial<Pick<Project, "title" | "description">>) => void;
  deleteProject: (id: string) => void;
  getProject: (id: string) => Project | undefined;
  getProjectDocuments: (projectId: string) => ProjectDocument[];
  createDocument: (projectId: string, title: string, description: string) => string;
  updateDocument: (id: string, updates: Partial<Pick<ProjectDocument, "title" | "description" | "content" | "status" | "wordCount">>) => void;
  deleteDocument: (id: string) => void;
  getDocument: (id: string) => ProjectDocument | undefined;
  addChatMessage: (documentId: string, role: "user" | "assistant", content: string) => void;
  addDocumentVersion: (documentId: string, content: string, changeDescription: string) => void;
  addLinkedDocument: (projectId: string, doc: Omit<LinkedDocument, 'id' | 'projectId' | 'linkedAt'>) => void;
  removeLinkedDocument: (id: string) => void;
  getProjectLinkedDocuments: (projectId: string) => LinkedDocument[];
  addProjectLink: (projectId: string, url: string, title: string, archiveId?: string) => string;
  updateProjectLink: (id: string, updates: Partial<Pick<ProjectLink, 'archiveId' | 'archiveStatus'>>) => void;
  removeProjectLink: (id: string) => void;
  getProjectLinks: (projectId: string) => ProjectLink[];
  createNote: (projectId: string, title: string, content: string) => string;
  updateNote: (id: string, updates: Partial<Pick<ProjectNote, "title" | "content">>) => void;
  deleteNote: (id: string) => void;
  getProjectNotes: (projectId: string) => ProjectNote[];
}

const ProjectsContext = createContext<ProjectsContextType | undefined>(undefined);

const PROJECTS_STORAGE_KEY = "projects";
const DOCUMENTS_STORAGE_KEY = "projectDocuments";
const LINKED_DOCUMENTS_STORAGE_KEY = "projectLinkedDocuments";
const PROJECT_LINKS_STORAGE_KEY = "projectLinks";
const PROJECT_NOTES_STORAGE_KEY = "projectNotes";

export const ProjectsProvider = ({ children }: { children: ReactNode }) => {
  const [projects, setProjects] = useState<Project[]>(() => {
    const stored = localStorage.getItem(PROJECTS_STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  });

  const [documents, setDocuments] = useState<ProjectDocument[]>(() => {
    const stored = localStorage.getItem(DOCUMENTS_STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  });

  const [linkedDocuments, setLinkedDocuments] = useState<LinkedDocument[]>(() => {
    const stored = localStorage.getItem(LINKED_DOCUMENTS_STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  });

  const [projectLinks, setProjectLinks] = useState<ProjectLink[]>(() => {
    const stored = localStorage.getItem(PROJECT_LINKS_STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  });

  const [projectNotes, setProjectNotes] = useState<ProjectNote[]>(() => {
    const stored = localStorage.getItem(PROJECT_NOTES_STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  });

  useEffect(() => {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
  }, [projects]);

  useEffect(() => {
    localStorage.setItem(DOCUMENTS_STORAGE_KEY, JSON.stringify(documents));
  }, [documents]);

  useEffect(() => {
    localStorage.setItem(LINKED_DOCUMENTS_STORAGE_KEY, JSON.stringify(linkedDocuments));
  }, [linkedDocuments]);

  useEffect(() => {
    localStorage.setItem(PROJECT_LINKS_STORAGE_KEY, JSON.stringify(projectLinks));
  }, [projectLinks]);

  useEffect(() => {
    localStorage.setItem(PROJECT_NOTES_STORAGE_KEY, JSON.stringify(projectNotes));
  }, [projectNotes]);

  const createProject = (title: string, description: string): string => {
    const newProject: Project = {
      id: `project-${Date.now()}`,
      title,
      description,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => [...prev, newProject]);
    return newProject.id;
  };

  const updateProject = (id: string, updates: Partial<Pick<Project, "title" | "description">>) => {
    setProjects((prev) =>
      prev.map((project) =>
        project.id === id
          ? { ...project, ...updates, updatedAt: new Date().toISOString() }
          : project
      )
    );
  };

  const deleteProject = (id: string) => {
    setProjects((prev) => prev.filter((project) => project.id !== id));
    setDocuments((prev) => prev.filter((doc) => doc.projectId !== id));
  };

  const getProject = (id: string): Project | undefined => {
    return projects.find((project) => project.id === id);
  };

  const getProjectDocuments = (projectId: string): ProjectDocument[] => {
    return documents.filter((doc) => doc.projectId === projectId);
  };

  const createDocument = (projectId: string, title: string, description: string): string => {
    const newDocument: ProjectDocument = {
      id: `doc-${Date.now()}`,
      projectId,
      title,
      description,
      content: "",
      status: "draft",
      wordCount: 0,
      chatMessages: [],
      versions: [],
      currentVersionIndex: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setDocuments((prev) => [...prev, newDocument]);
    
    // Update project's updatedAt
    setProjects((prev) =>
      prev.map((project) =>
        project.id === projectId
          ? { ...project, updatedAt: new Date().toISOString() }
          : project
      )
    );
    
    return newDocument.id;
  };

  const updateDocument = (id: string, updates: Partial<Pick<ProjectDocument, "title" | "content" | "status" | "wordCount">>) => {
    setDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id === id) {
          const wordCount = updates.content !== undefined 
            ? updates.content.trim().split(/\s+/).filter(Boolean).length 
            : doc.wordCount;
          return { ...doc, ...updates, wordCount, updatedAt: new Date().toISOString() };
        }
        return doc;
      })
    );
  };

  const deleteDocument = (id: string) => {
    setDocuments((prev) => prev.filter((doc) => doc.id !== id));
  };

  const getDocument = (id: string): ProjectDocument | undefined => {
    return documents.find((doc) => doc.id === id);
  };

  const addChatMessage = (documentId: string, role: "user" | "assistant", content: string) => {
    const newMessage: ChatMessage = {
      id: `msg-${Date.now()}`,
      role,
      content,
      timestamp: new Date().toISOString(),
    };
    setDocuments((prev) =>
      prev.map((doc) =>
        doc.id === documentId
          ? { ...doc, chatMessages: [...doc.chatMessages, newMessage], updatedAt: new Date().toISOString() }
          : doc
      )
    );
  };

  const addDocumentVersion = (documentId: string, content: string, changeDescription: string) => {
    setDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id === documentId) {
          const newVersion: DocumentVersion = {
            id: `version-${Date.now()}`,
            versionNumber: doc.versions.length + 1,
            content,
            changeDescription,
            createdAt: new Date().toISOString(),
          };
          return {
            ...doc,
            versions: [...doc.versions, newVersion],
            currentVersionIndex: doc.versions.length,
            updatedAt: new Date().toISOString(),
          };
        }
        return doc;
      })
    );
  };

  const addLinkedDocument = (projectId: string, doc: Omit<LinkedDocument, 'id' | 'projectId' | 'linkedAt'>) => {
    const newLinkedDoc: LinkedDocument = {
      ...doc,
      id: `linked-${Date.now()}`,
      projectId,
      linkedAt: new Date().toISOString(),
    };
    setLinkedDocuments((prev) => [...prev, newLinkedDoc]);
  };

  const removeLinkedDocument = (id: string) => {
    setLinkedDocuments((prev) => prev.filter((doc) => doc.id !== id));
  };

  const getProjectLinkedDocuments = (projectId: string): LinkedDocument[] => {
    return linkedDocuments.filter((doc) => doc.projectId === projectId);
  };

  const addProjectLink = (projectId: string, url: string, title: string, archiveId?: string): string => {
    const linkId = `link-${Date.now()}`;
    const newLink: ProjectLink = {
      id: linkId,
      projectId,
      url,
      title,
      archiveId,
      archiveStatus: archiveId ? 'success' : 'pending',
      addedAt: new Date().toISOString(),
    };
    setProjectLinks((prev) => [...prev, newLink]);
    return linkId;
  };

  const updateProjectLink = (id: string, updates: Partial<Pick<ProjectLink, 'archiveId' | 'archiveStatus'>>) => {
    setProjectLinks((prev) =>
      prev.map((link) =>
        link.id === id ? { ...link, ...updates } : link
      )
    );
  };

  const removeProjectLink = (id: string) => {
    setProjectLinks((prev) => prev.filter((link) => link.id !== id));
  };

  const getProjectLinks = (projectId: string): ProjectLink[] => {
    return projectLinks.filter((link) => link.projectId === projectId);
  };

  const createNote = (projectId: string, title: string, content: string): string => {
    const noteId = `note-${Date.now()}`;
    const newNote: ProjectNote = {
      id: noteId,
      projectId,
      title,
      content,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setProjectNotes((prev) => [...prev, newNote]);
    return noteId;
  };

  const updateNote = (id: string, updates: Partial<Pick<ProjectNote, "title" | "content">>) => {
    setProjectNotes((prev) =>
      prev.map((note) =>
        note.id === id
          ? { ...note, ...updates, updatedAt: new Date().toISOString() }
          : note
      )
    );
  };

  const deleteNote = (id: string) => {
    setProjectNotes((prev) => prev.filter((note) => note.id !== id));
  };

  const getProjectNotes = (projectId: string): ProjectNote[] => {
    return projectNotes.filter((note) => note.projectId === projectId);
  };

  return (
    <ProjectsContext.Provider
      value={{
        projects,
        documents,
        linkedDocuments,
        projectLinks,
        projectNotes,
        createProject,
        updateProject,
        deleteProject,
        getProject,
        getProjectDocuments,
        createDocument,
        updateDocument,
        deleteDocument,
        getDocument,
        addChatMessage,
        addDocumentVersion,
        addLinkedDocument,
        removeLinkedDocument,
        getProjectLinkedDocuments,
        addProjectLink,
        updateProjectLink,
        removeProjectLink,
        getProjectLinks,
        createNote,
        updateNote,
        deleteNote,
        getProjectNotes,
      }}
    >
      {children}
    </ProjectsContext.Provider>
  );
};

export const useProjects = () => {
  const context = useContext(ProjectsContext);
  if (context === undefined) {
    throw new Error("useProjects must be used within a ProjectsProvider");
  }
  return context;
};
