import { createContext, useContext, useState, ReactNode, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./AuthContext";
import { toast } from "sonner";
import { env } from "@/lib/env";
import { researchFetch } from "@/lib/apiAuth";
import { mergeById } from "@/utils/mergeById";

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
  templateId: string | null;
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
  userId: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  starred: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LinkedDocument {
  id: string;
  projectId: string;
  docId: string | null;
  sourceId: string;
  sourceType: 'mcl' | 'mac';
  title: string;
  sectionNumber?: string;
  ruleStart?: string;
  ruleEnd?: string;
  description: string;
  linkedAt: string;
  linkScope: 'section' | 'chapter' | 'act';
  chapter?: string;
  actName?: string;
  sectionCount?: number;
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

export interface ProjectFile {
  id: string;
  projectId: string;
  userId: string;
  name: string;
  type: string;
  size: number;
  storagePath: string;
  aiText?: string;
  aiStatus?: 'pending' | 'processing' | 'success' | 'failed';
  createdAt: string;
  updatedAt: string;
}

export interface ScreenshotFile {
  id: string;
  projectId: string;
  userId: string;
  name: string;
  storagePath: string;
  publicUrl: string;
  sourceUrl?: string;
  createdAt: string;
}

interface ProjectsContextType {
  projects: Project[];
  documents: ProjectDocument[];
  linkedDocuments: LinkedDocument[];
  projectLinks: ProjectLink[];
  projectNotes: ProjectNote[];
  projectFiles: ProjectFile[];
  screenshotFiles: ScreenshotFile[];
  isLoading: boolean;
  createProject: (title: string, description: string, coverImageUrl?: string | null) => Promise<string | null>;
  updateProject: (id: string, updates: Partial<Pick<Project, "title" | "description" | "coverImageUrl" | "starred">>) => Promise<void>;
  toggleProjectStar: (id: string) => Promise<void>;
  getStarredProjects: () => Project[];
  deleteProject: (id: string) => Promise<void>;
  getProject: (id: string) => Project | undefined;
  getProjectDocuments: (projectId: string) => ProjectDocument[];
  createDocument: (projectId: string, title: string, description: string, templateId?: string | null) => Promise<string | null>;
  updateDocument: (id: string, updates: Partial<Pick<ProjectDocument, "title" | "description" | "content" | "status" | "wordCount">>) => Promise<void>;
  deleteDocument: (id: string) => Promise<void>;
  getDocument: (id: string) => ProjectDocument | undefined;
  addChatMessage: (documentId: string, role: "user" | "assistant", content: string) => Promise<void>;
  addDocumentVersion: (documentId: string, content: string, changeDescription: string) => Promise<void>;
  applyRemoteDocumentUpdate: (documentId: string, update: { content: string; wordCount: number; versionId: string; versionNumber: number; changeDescription?: string; createdAt?: string }) => void;
  addLinkedDocument: (projectId: string, doc: Omit<LinkedDocument, 'id' | 'projectId' | 'linkedAt'>) => Promise<void>;
  removeLinkedDocument: (id: string) => Promise<void>;
  getProjectLinkedDocuments: (projectId: string) => LinkedDocument[];
  isScopeLinked: (projectId: string, scope: 'chapter' | 'act', chapter: string, actName?: string) => boolean;
  addProjectLink: (projectId: string, url: string, title: string, archiveId?: string) => Promise<string | null>;
  updateProjectLink: (id: string, updates: Partial<Pick<ProjectLink, 'archiveId' | 'archiveStatus'>>) => Promise<void>;
  removeProjectLink: (id: string) => Promise<void>;
  getProjectLinks: (projectId: string) => ProjectLink[];
  createNote: (projectId: string, title: string, content: string) => Promise<string | null>;
  updateNote: (id: string, updates: Partial<Pick<ProjectNote, "title" | "content">>) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;
  getProjectNotes: (projectId: string) => ProjectNote[];
  uploadProjectFile: (projectId: string, file: File) => Promise<void>;
  deleteProjectFile: (fileId: string) => Promise<void>;
  getProjectFiles: (projectId: string) => ProjectFile[];
  downloadProjectFile: (fileId: string) => Promise<void>;
  getProjectScreenshots: (projectId: string) => ScreenshotFile[];
  refreshProjects: () => Promise<void>;
  syncProjectResources: (projectId: string) => Promise<void>;
}

const ProjectsContext = createContext<ProjectsContextType | undefined>(undefined);

// localStorage keys for migration
const PROJECTS_STORAGE_KEY = "projects";
const DOCUMENTS_STORAGE_KEY = "projectDocuments";
const LINKED_DOCUMENTS_STORAGE_KEY = "projectLinkedDocuments";
const PROJECT_LINKS_STORAGE_KEY = "projectLinks";
const PROJECT_NOTES_STORAGE_KEY = "projectNotes";
const PROJECT_FILES_DB_TABLE = "project_files";
const PROJECT_FILES_STORAGE_BUCKET = "project-files";

// Helper to convert DB rows to interfaces
const dbProjectToProject = (row: { id: string; user_id: string; title: string; description?: string; cover_image_url?: string | null; starred?: boolean | null; created_at: string; updated_at: string }): Project => ({
  id: row.id,
  userId: row.user_id,
  title: row.title,
  description: row.description || '',
  coverImageUrl: row.cover_image_url || null,
  starred: row.starred || false,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const dbDocumentToDocument = (row: { id: string; project_id: string; title: string; description?: string; content?: string; template_id?: string | null; status: string; word_count: number; current_version_index: number; created_at: string; updated_at: string }, messages: ChatMessage[], versions: DocumentVersion[]): ProjectDocument => ({
  id: row.id,
  projectId: row.project_id,
  title: row.title,
  description: row.description || '',
  content: row.content || '',
  templateId: row.template_id || null,
  status: row.status as "draft" | "generating" | "complete",
  wordCount: row.word_count || 0,
  currentVersionIndex: row.current_version_index || 0,
  chatMessages: messages,
  versions: versions,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const dbNoteToNote = (row: any): ProjectNote => ({
  id: row.id,
  projectId: row.project_id,
  title: row.title,
  content: row.content || '',
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const dbLinkedDocToLinkedDoc = (row: any): LinkedDocument => ({
  id: row.id,
  projectId: row.project_id,
  docId: row.doc_id ?? null,
  sourceId: row.source_id,
  sourceType: row.source_type as 'mcl' | 'mac',
  title: row.title,
  sectionNumber: row.section_number,
  ruleStart: row.rule_start,
  ruleEnd: row.rule_end,
  description: row.description || '',
  linkedAt: row.linked_at,
  linkScope: (row.link_scope as LinkedDocument['linkScope']) || 'section',
  chapter: row.chapter ?? undefined,
  actName: row.act_name ?? undefined,
  sectionCount: row.section_count ?? undefined,
});

const dbLinkToLink = (row: any): ProjectLink => ({
  id: row.id,
  projectId: row.project_id,
  url: row.url,
  title: row.title,
  archiveId: row.archive_id,
  archiveStatus: row.archive_status as 'pending' | 'success' | 'failed' | undefined,
  addedAt: row.added_at,
});

const dbFileToFile = (row: any): ProjectFile => ({
  id: row.id,
  projectId: row.project_id,
  userId: row.user_id,
  name: row.name,
  type: row.type,
  size: row.size,
  storagePath: row.storage_path,
  aiText: row.ai_text,
  aiStatus: row.ai_text ? 'success' : 'pending',
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const dbRowToScreenshot = (row: any): ScreenshotFile => ({
  id: row.id,
  projectId: row.project_id,
  userId: row.user_id,
  name: row.name,
  storagePath: row.storage_path,
  publicUrl: row.public_url,
  sourceUrl: row.source_url || undefined,
  createdAt: row.created_at,
});

export const ProjectsProvider = ({ children }: { children: ReactNode }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [documents, setDocuments] = useState<ProjectDocument[]>([]);
  const [linkedDocuments, setLinkedDocuments] = useState<LinkedDocument[]>([]);
  const [projectLinks, setProjectLinks] = useState<ProjectLink[]>([]);
  const [projectNotes, setProjectNotes] = useState<ProjectNote[]>([]);
  const [projectFiles, setProjectFiles] = useState<ProjectFile[]>([]);
  const [screenshotFiles, setScreenshotFiles] = useState<ScreenshotFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { user, isAuthenticated } = useAuth();

  // Fetch all project data from Supabase
  const fetchProjectData = useCallback(async () => {
    if (!isAuthenticated || !user) {
      setProjects([]);
      setDocuments([]);
      setLinkedDocuments([]);
      setProjectLinks([]);
      setProjectNotes([]);
      setProjectFiles([]);
      setScreenshotFiles([]);
      setIsLoading(false);
      return;
    }

    try {
      // Fetch all data in parallel
      const results = await Promise.all([
        supabase.from('projects').select('*').order('updated_at', { ascending: false }),
        supabase.from('project_documents').select('*').order('updated_at', { ascending: false }),
        supabase.from('project_document_versions').select('*').order('version_number', { ascending: true }),
        supabase.from('project_document_messages').select('*').order('created_at', { ascending: true }),
        supabase.from('project_notes').select('*').order('updated_at', { ascending: false }),
        supabase.from('project_linked_documents').select('*').order('linked_at', { ascending: false }),
        supabase.from('project_links').select('*').order('added_at', { ascending: false }),
        supabase.from(PROJECT_FILES_DB_TABLE as any).select('*').order('created_at', { ascending: false }),
        supabase.from('files' as any).select('*').order('created_at', { ascending: false }),
      ]);

      const [projectsRes, docsRes, versionsRes, messagesRes, notesRes, linkedRes, linksRes, filesRes, screenshotsRes] = results as any[];

      if (projectsRes.error) throw projectsRes.error;
      if (docsRes.error) throw docsRes.error;
      if (versionsRes.error) throw versionsRes.error;
      if (messagesRes.error) throw messagesRes.error;
      if (notesRes.error) throw notesRes.error;
      if (linkedRes.error) throw linkedRes.error;
      if (linksRes.error) throw linksRes.error;
      if (filesRes.error) throw filesRes.error;
      // Screenshots table may not exist yet — ignore errors gracefully
      const screenshotsData = screenshotsRes.error ? [] : (screenshotsRes.data || []);

      // Group versions and messages by document ID
      const versionsByDoc: Record<string, DocumentVersion[]> = {};
      const messagesByDoc: Record<string, ChatMessage[]> = {};

      (versionsRes.data || []).forEach((v: any) => {
        if (!versionsByDoc[v.document_id]) versionsByDoc[v.document_id] = [];
        versionsByDoc[v.document_id].push({
          id: v.id,
          versionNumber: v.version_number,
          content: v.content,
          changeDescription: v.change_description || '',
          createdAt: v.created_at,
        });
      });

      (messagesRes.data || []).forEach((m: any) => {
        if (!messagesByDoc[m.document_id]) messagesByDoc[m.document_id] = [];
        messagesByDoc[m.document_id].push({
          id: m.id,
          role: m.role as "user" | "assistant",
          content: m.content,
          timestamp: m.created_at,
        });
      });

      setProjects((projectsRes.data || []).map(dbProjectToProject));
      setDocuments((docsRes.data || []).map((d: any) =>
        dbDocumentToDocument(d, messagesByDoc[d.id] || [], versionsByDoc[d.id] || [])
      ));
      setProjectNotes((notesRes.data || []).map(dbNoteToNote));
      setLinkedDocuments((linkedRes.data || []).map(dbLinkedDocToLinkedDoc));
      setProjectLinks((linksRes.data || []).map(dbLinkToLink));
      setProjectFiles((filesRes.data || []).map(dbFileToFile));
      setScreenshotFiles(screenshotsData.map(dbRowToScreenshot));
    } catch (error) {
      console.error('Error fetching project data:', error);
      toast.error('Failed to load projects');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user]);

  // Re-fetches just one project's resources and merges any rows not already
  // in state. Used for polling so resources saved elsewhere (browser
  // extension, an automation, another tab) show up without a page reload.
  const syncProjectResources = useCallback(async (projectId: string) => {
    if (!user) return;

    try {
      const [linksRes, filesRes, screenshotsRes, notesRes, linkedRes] = await Promise.all([
        supabase.from('project_links').select('*').eq('project_id', projectId).order('added_at', { ascending: false }),
        supabase.from(PROJECT_FILES_DB_TABLE as any).select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
        supabase.from('files' as any).select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
        supabase.from('project_notes').select('*').eq('project_id', projectId).order('updated_at', { ascending: false }),
        supabase.from('project_linked_documents').select('*').eq('project_id', projectId).order('linked_at', { ascending: false }),
      ]);

      if (!linksRes.error) {
        const incoming = (linksRes.data || []).map(dbLinkToLink);
        setProjectLinks(prev => mergeById(prev, incoming));
      }
      if (!filesRes.error) {
        const incoming = (filesRes.data || []).map(dbFileToFile);
        setProjectFiles(prev => {
          // aiStatus is derived from ai_text, so the DB can only ever say
          // 'pending' or 'success' — 'processing'/'failed' are local-only
          // states set while this tab awaits the AI-processing call. Don't
          // let a poll (which always sees 'pending' mid-flight) stomp them.
          const preserved = incoming.map(file => {
            const existingFile = prev.find(f => f.id === file.id);
            const isLocalOnlyStatus = existingFile?.aiStatus === 'processing' || existingFile?.aiStatus === 'failed';
            return isLocalOnlyStatus && file.aiStatus === 'pending'
              ? { ...file, aiStatus: existingFile.aiStatus }
              : file;
          });
          return mergeById(prev, preserved);
        });
      }
      // Screenshots table may not exist yet — ignore errors gracefully, same as fetchProjectData.
      if (!screenshotsRes.error) {
        const incoming = (screenshotsRes.data || []).map(dbRowToScreenshot);
        setScreenshotFiles(prev => mergeById(prev, incoming));
      }
      if (!notesRes.error) {
        const incoming = (notesRes.data || []).map(dbNoteToNote);
        setProjectNotes(prev => mergeById(prev, incoming));
      }
      if (!linkedRes.error) {
        const incoming = (linkedRes.data || []).map(dbLinkedDocToLinkedDoc);
        setLinkedDocuments(prev => mergeById(prev, incoming));
      }
    } catch (error) {
      console.error('Error syncing project resources:', error);
    }
  }, [user]);

  // Migrate localStorage data to Supabase
  const migrateLocalStorageData = useCallback(async () => {
    if (!user) return;

    const storedProjects = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!storedProjects) return;

    try {
      const localProjects = JSON.parse(storedProjects) as any[];
      if (localProjects.length === 0) {
        localStorage.removeItem(PROJECTS_STORAGE_KEY);
        return;
      }

      // Create a mapping from old IDs to new UUIDs
      const idMapping: Record<string, string> = {};

      // Insert projects
      for (const p of localProjects) {
        const { data, error } = await supabase
          .from('projects')
          .insert({
            user_id: user.id,
            title: p.title,
            description: p.description || '',
          })
          .select()
          .single();

        if (error) throw error;
        idMapping[p.id] = data.id;
      }

      // Migrate documents
      const storedDocs = localStorage.getItem(DOCUMENTS_STORAGE_KEY);
      if (storedDocs) {
        const localDocs = JSON.parse(storedDocs) as any[];
        for (const doc of localDocs) {
          const newProjectId = idMapping[doc.projectId];
          if (!newProjectId) continue;

          const { data: docData, error: docError } = await supabase
            .from('project_documents')
            .insert({
              project_id: newProjectId,
              user_id: user.id,
              title: doc.title,
              description: doc.description || '',
              content: doc.content || '',
              status: doc.status || 'draft',
              word_count: doc.wordCount || 0,
              current_version_index: doc.currentVersionIndex || 0,
            })
            .select()
            .single();

          if (docError) continue;

          // Migrate versions
          if (doc.versions?.length > 0) {
            await supabase.from('project_document_versions').insert(
              doc.versions.map((v: any) => ({
                document_id: docData.id,
                version_number: v.versionNumber,
                content: v.content,
                change_description: v.changeDescription || '',
              }))
            );
          }

          // Migrate chat messages
          if (doc.chatMessages?.length > 0) {
            await supabase.from('project_document_messages').insert(
              doc.chatMessages.map((m: any) => ({
                document_id: docData.id,
                role: m.role,
                content: m.content,
              }))
            );
          }
        }
        localStorage.removeItem(DOCUMENTS_STORAGE_KEY);
      }

      // Migrate notes
      const storedNotes = localStorage.getItem(PROJECT_NOTES_STORAGE_KEY);
      if (storedNotes) {
        const localNotes = JSON.parse(storedNotes) as any[];
        for (const note of localNotes) {
          const newProjectId = idMapping[note.projectId];
          if (!newProjectId) continue;

          await supabase.from('project_notes').insert({
            project_id: newProjectId,
            user_id: user.id,
            title: note.title,
            content: note.content || '',
          });
        }
        localStorage.removeItem(PROJECT_NOTES_STORAGE_KEY);
      }

      // Migrate linked documents
      const storedLinked = localStorage.getItem(LINKED_DOCUMENTS_STORAGE_KEY);
      if (storedLinked) {
        const localLinked = JSON.parse(storedLinked) as any[];
        for (const linked of localLinked) {
          const newProjectId = idMapping[linked.projectId];
          if (!newProjectId) continue;

          await supabase.from('project_linked_documents').insert({
            project_id: newProjectId,
            user_id: user.id,
            doc_id: linked.docId,
            source_id: linked.sourceId,
            source_type: linked.sourceType,
            title: linked.title,
            section_number: linked.sectionNumber,
            rule_start: linked.ruleStart,
            rule_end: linked.ruleEnd,
            description: linked.description || '',
          });
        }
        localStorage.removeItem(LINKED_DOCUMENTS_STORAGE_KEY);
      }

      // Migrate project links
      const storedLinks = localStorage.getItem(PROJECT_LINKS_STORAGE_KEY);
      if (storedLinks) {
        const localLinks = JSON.parse(storedLinks) as any[];
        for (const link of localLinks) {
          const newProjectId = idMapping[link.projectId];
          if (!newProjectId) continue;

          await supabase.from('project_links').insert({
            project_id: newProjectId,
            user_id: user.id,
            url: link.url,
            title: link.title,
            archive_id: link.archiveId || null,
            archive_status: link.archiveStatus || 'pending',
          });
        }
        localStorage.removeItem(PROJECT_LINKS_STORAGE_KEY);
      }

      localStorage.removeItem(PROJECTS_STORAGE_KEY);
      toast.success(`Migrated ${localProjects.length} project(s) to the cloud`);
      await fetchProjectData();
    } catch (error) {
      console.error('Error migrating projects:', error);
    }
  }, [user, fetchProjectData]);

  useEffect(() => {
    if (isAuthenticated && user) {
      fetchProjectData().then(() => {
        migrateLocalStorageData();
      });
    } else {
      setProjects([]);
      setDocuments([]);
      setLinkedDocuments([]);
      setProjectLinks([]);
      setProjectNotes([]);
      setProjectFiles([]);
      setScreenshotFiles([]);
      setIsLoading(false);
    }
  }, [isAuthenticated, user, fetchProjectData, migrateLocalStorageData]);

  // ====== PROJECT CRUD ======
  const createProject = async (title: string, description: string, coverImageUrl?: string | null): Promise<string | null> => {
    if (!user) return null;

    try {
      const { data, error } = await supabase
        .from('projects')
        .insert({
          user_id: user.id,
          title,
          description,
          cover_image_url: coverImageUrl || null,
        })
        .select()
        .single();

      if (error) throw error;

      setProjects(prev => [dbProjectToProject(data), ...prev]);
      return data.id;
    } catch (error) {
      console.error('Error creating project:', error);
      toast.error('Failed to create project');
      return null;
    }
  };

  const updateProject = async (id: string, updates: Partial<Pick<Project, "title" | "description" | "coverImageUrl" | "starred">>) => {
    if (!user) return;

    try {
      // Convert to DB column names
      const dbUpdates: Record<string, any> = {};
      if (updates.title !== undefined) dbUpdates.title = updates.title;
      if (updates.description !== undefined) dbUpdates.description = updates.description;
      if (updates.coverImageUrl !== undefined) dbUpdates.cover_image_url = updates.coverImageUrl;
      if (updates.starred !== undefined) dbUpdates.starred = updates.starred;

      const { error } = await supabase
        .from('projects')
        .update(dbUpdates)
        .eq('id', id);

      if (error) throw error;

      setProjects(prev =>
        prev.map(p => p.id === id ? { ...p, ...updates, updatedAt: new Date().toISOString() } : p)
      );
    } catch (error) {
      console.error('Error updating project:', error);
      toast.error('Failed to update project');
    }
  };

  const toggleProjectStar = async (id: string) => {
    const project = projects.find(p => p.id === id);
    if (!project) return;
    await updateProject(id, { starred: !project.starred });
  };

  const getStarredProjects = (): Project[] => {
    return projects.filter(p => p.starred);
  };

  const deleteProject = async (id: string) => {
    if (!user) return;

    try {
      const { error } = await supabase
        .from('projects')
        .delete()
        .eq('id', id);

      if (error) throw error;

      setProjects(prev => prev.filter(p => p.id !== id));
      setDocuments(prev => prev.filter(d => d.projectId !== id));
      setProjectNotes(prev => prev.filter(n => n.projectId !== id));
      setLinkedDocuments(prev => prev.filter(l => l.projectId !== id));
      setProjectLinks(prev => prev.filter(l => l.projectId !== id));
      setProjectFiles(prev => prev.filter(f => f.projectId !== id));
      setScreenshotFiles(prev => prev.filter(s => s.projectId !== id));
    } catch (error) {
      console.error('Error deleting project:', error);
      toast.error('Failed to delete project');
    }
  };

  const getProject = (id: string): Project | undefined => {
    return projects.find(p => p.id === id);
  };

  // ====== DOCUMENT CRUD ======
  const getProjectDocuments = (projectId: string): ProjectDocument[] => {
    return documents.filter(d => d.projectId === projectId);
  };

  const createDocument = async (projectId: string, title: string, description: string, templateId?: string | null): Promise<string | null> => {
    if (!user) return null;

    try {
      const { data, error } = await supabase
        .from('project_documents')
        .insert({
          project_id: projectId,
          user_id: user.id,
          title,
          description,
          template_id: templateId || null,
          content: '',
          status: 'draft',
          word_count: 0,
          current_version_index: 0,
        })
        .select()
        .single();

      if (error) throw error;

      setDocuments(prev => [dbDocumentToDocument(data, [], []), ...prev]);

      // Update project's updated_at
      await supabase.from('projects').update({}).eq('id', projectId);
      setProjects(prev =>
        prev.map(p => p.id === projectId ? { ...p, updatedAt: new Date().toISOString() } : p)
      );

      return data.id;
    } catch (error) {
      console.error('Error creating document:', error);
      toast.error('Failed to create document');
      return null;
    }
  };

  const updateDocument = async (id: string, updates: Partial<Pick<ProjectDocument, "title" | "description" | "content" | "status" | "wordCount">>) => {
    if (!user) return;

    const dbUpdates: Record<string, any> = {};
    if (updates.title !== undefined) dbUpdates.title = updates.title;
    if (updates.description !== undefined) dbUpdates.description = updates.description;
    if (updates.content !== undefined) {
      dbUpdates.content = updates.content;
      dbUpdates.word_count = updates.content.trim().split(/\s+/).filter(Boolean).length;
    }
    if (updates.status !== undefined) dbUpdates.status = updates.status;
    if (updates.wordCount !== undefined) dbUpdates.word_count = updates.wordCount;

    // Optimistic update: reflect changes in local state immediately so the editor
    // doesn't see stale content during the async network round-trip.
    setDocuments(prev =>
      prev.map(d => {
        if (d.id === id) {
          const wordCount = updates.content !== undefined
            ? updates.content.trim().split(/\s+/).filter(Boolean).length
            : d.wordCount;
          return { ...d, ...updates, wordCount, updatedAt: new Date().toISOString() };
        }
        return d;
      })
    );

    try {
      const { error } = await supabase
        .from('project_documents')
        .update(dbUpdates)
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error updating document:', error);
      toast.error('Failed to update document');
    }
  };

  const deleteDocument = async (id: string) => {
    if (!user) return;

    try {
      const { error } = await supabase
        .from('project_documents')
        .delete()
        .eq('id', id);

      if (error) throw error;

      setDocuments(prev => prev.filter(d => d.id !== id));
    } catch (error) {
      console.error('Error deleting document:', error);
      toast.error('Failed to delete document');
    }
  };

  const getDocument = (id: string): ProjectDocument | undefined => {
    return documents.find(d => d.id === id);
  };

  const addChatMessage = async (documentId: string, role: "user" | "assistant", content: string) => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('project_document_messages')
        .insert({
          document_id: documentId,
          role,
          content,
        })
        .select()
        .single();

      if (error) throw error;

      const newMessage: ChatMessage = {
        id: data.id,
        role,
        content,
        timestamp: data.created_at,
      };

      setDocuments(prev =>
        prev.map(d =>
          d.id === documentId
            ? { ...d, chatMessages: [...d.chatMessages, newMessage], updatedAt: new Date().toISOString() }
            : d
        )
      );
    } catch (error) {
      console.error('Error adding chat message:', error);
    }
  };

  // Applied after the backend writes a new version row + updated content.
  // This updates local state only (no DB writes), keeping the UI in sync.
  const applyRemoteDocumentUpdate = (
    documentId: string,
    update: { content: string; wordCount: number; versionId: string; versionNumber: number; changeDescription?: string; createdAt?: string }
  ) => {
    setDocuments(prev =>
      prev.map(d => {
        if (d.id !== documentId) return d;
        const newVersion: DocumentVersion = {
          id: update.versionId,
          versionNumber: update.versionNumber,
          content: update.content,
          changeDescription: update.changeDescription || '',
          createdAt: update.createdAt || new Date().toISOString(),
        };
        const versions = [...d.versions.filter(v => v.id !== update.versionId), newVersion]
          .sort((a, b) => a.versionNumber - b.versionNumber);
        return {
          ...d,
          content: update.content,
          wordCount: update.wordCount,
          versions,
          currentVersionIndex: versions.findIndex(v => v.id === update.versionId),
          updatedAt: new Date().toISOString(),
        };
      })
    );
  };

  const addDocumentVersion = async (documentId: string, content: string, changeDescription: string) => {
    if (!user) return;

    const doc = documents.find(d => d.id === documentId);
    if (!doc) return;

    try {
      const { data, error } = await supabase
        .from('project_document_versions')
        .insert({
          document_id: documentId,
          version_number: doc.versions.length + 1,
          content,
          change_description: changeDescription,
        })
        .select()
        .single();

      if (error) throw error;

      const newVersion: DocumentVersion = {
        id: data.id,
        versionNumber: data.version_number,
        content: data.content,
        changeDescription: data.change_description || '',
        createdAt: data.created_at,
      };

      // Update the document's current_version_index
      await supabase
        .from('project_documents')
        .update({ current_version_index: doc.versions.length })
        .eq('id', documentId);

      setDocuments(prev =>
        prev.map(d => {
          if (d.id === documentId) {
            return {
              ...d,
              versions: [...d.versions, newVersion],
              currentVersionIndex: d.versions.length,
              updatedAt: new Date().toISOString(),
            };
          }
          return d;
        })
      );
    } catch (error) {
      console.error('Error adding document version:', error);
    }
  };

  // ====== LINKED DOCUMENTS ======
  const addLinkedDocument = async (projectId: string, doc: Omit<LinkedDocument, 'id' | 'projectId' | 'linkedAt'>) => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('project_linked_documents')
        .insert({
          project_id: projectId,
          user_id: user.id,
          doc_id: doc.docId,
          source_id: doc.sourceId,
          source_type: doc.sourceType,
          title: doc.title,
          section_number: doc.sectionNumber,
          rule_start: doc.ruleStart,
          rule_end: doc.ruleEnd,
          description: doc.description,
          link_scope: doc.linkScope ?? 'section',
          chapter: doc.chapter ?? null,
          act_name: doc.actName ?? null,
          section_count: doc.sectionCount ?? null,
        })
        .select()
        .single();

      if (error) throw error;

      setLinkedDocuments(prev => [dbLinkedDocToLinkedDoc(data), ...prev]);
    } catch (error) {
      console.error('Error adding linked document:', error);
      toast.error('Failed to link document');
    }
  };

  const removeLinkedDocument = async (id: string) => {
    if (!user) return;

    try {
      const { error } = await supabase
        .from('project_linked_documents')
        .delete()
        .eq('id', id);

      if (error) throw error;

      setLinkedDocuments(prev => prev.filter(l => l.id !== id));
    } catch (error) {
      console.error('Error removing linked document:', error);
      toast.error('Failed to remove linked document');
    }
  };

  const getProjectLinkedDocuments = (projectId: string): LinkedDocument[] => {
    return linkedDocuments.filter(l => l.projectId === projectId);
  };

  const isScopeLinked = (projectId: string, scope: 'chapter' | 'act', chapter: string, actName?: string): boolean => {
    return linkedDocuments.some(
      (l) =>
        l.projectId === projectId &&
        l.linkScope === scope &&
        l.chapter === chapter &&
        (scope === 'chapter' || l.actName === actName)
    );
  };

  // ====== PROJECT LINKS ======
  const addProjectLink = async (projectId: string, url: string, title: string, archiveId?: string): Promise<string | null> => {
    if (!user) return null;

    try {
      const { data, error } = await supabase
        .from('project_links')
        .insert({
          project_id: projectId,
          user_id: user.id,
          url,
          title,
          archive_id: archiveId || null,
          archive_status: archiveId ? 'success' : 'pending',
        })
        .select()
        .single();

      if (error) throw error;

      setProjectLinks(prev => [dbLinkToLink(data), ...prev]);
      return data.id;
    } catch (error) {
      console.error('Error adding project link:', error);
      toast.error('Failed to add link');
      return null;
    }
  };

  const updateProjectLink = async (id: string, updates: Partial<Pick<ProjectLink, 'archiveId' | 'archiveStatus'>>) => {
    if (!user) return;

    const dbUpdates: Record<string, any> = {};
    if (updates.archiveId !== undefined) dbUpdates.archive_id = updates.archiveId;
    if (updates.archiveStatus !== undefined) dbUpdates.archive_status = updates.archiveStatus;

    try {
      const { error } = await supabase
        .from('project_links')
        .update(dbUpdates)
        .eq('id', id);

      if (error) throw error;

      setProjectLinks(prev =>
        prev.map(l => l.id === id ? { ...l, ...updates } : l)
      );
    } catch (error) {
      console.error('Error updating project link:', error);
    }
  };

  const removeProjectLink = async (id: string) => {
    if (!user) return;

    try {
      const { error } = await supabase
        .from('project_links')
        .delete()
        .eq('id', id);

      if (error) throw error;

      setProjectLinks(prev => prev.filter(l => l.id !== id));
    } catch (error) {
      console.error('Error removing project link:', error);
      toast.error('Failed to remove link');
    }
  };

  const getProjectLinks = (projectId: string): ProjectLink[] => {
    return projectLinks.filter(l => l.projectId === projectId);
  };

  // ====== NOTES ======
  const createNote = async (projectId: string, title: string, content: string): Promise<string | null> => {
    if (!user) return null;

    try {
      const { data, error } = await supabase
        .from('project_notes')
        .insert({
          project_id: projectId,
          user_id: user.id,
          title,
          content,
        })
        .select()
        .single();

      if (error) throw error;

      setProjectNotes(prev => [dbNoteToNote(data), ...prev]);
      return data.id;
    } catch (error) {
      console.error('Error creating note:', error);
      toast.error('Failed to create note');
      return null;
    }
  };

  const updateNote = async (id: string, updates: Partial<Pick<ProjectNote, "title" | "content">>) => {
    if (!user) return;

    try {
      const { error } = await supabase
        .from('project_notes')
        .update(updates)
        .eq('id', id);

      if (error) throw error;

      setProjectNotes(prev =>
        prev.map(n => n.id === id ? { ...n, ...updates, updatedAt: new Date().toISOString() } : n)
      );
    } catch (error) {
      console.error('Error updating note:', error);
      toast.error('Failed to update note');
    }
  };

  const deleteNote = async (id: string) => {
    if (!user) return;

    try {
      const { error } = await supabase
        .from('project_notes')
        .delete()
        .eq('id', id);

      if (error) throw error;

      setProjectNotes(prev => prev.filter(n => n.id !== id));
    } catch (error) {
      console.error('Error deleting note:', error);
      toast.error('Failed to delete note');
    }
  };

  const getProjectNotes = (projectId: string): ProjectNote[] => {
    return projectNotes.filter(n => n.projectId === projectId);
  };

  // ====== FILES ======
  const uploadProjectFile = async (projectId: string, file: File) => {
    if (!user) return;

    const toastId = `upload-${Date.now()}-${file.name}`;
    toast.loading(`Uploading ${file.name}...`, { id: toastId });

    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;
      const filePath = `${user.id}/${projectId}/${fileName}`;

      // 1. Upload to Storage
      const { error: uploadError } = await supabase.storage
        .from(PROJECT_FILES_STORAGE_BUCKET)
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      // 2. Insert into DB
      const { data, error: dbError } = await supabase
        .from(PROJECT_FILES_DB_TABLE as any)
        .insert({
          project_id: projectId,
          user_id: user.id,
          name: file.name,
          type: file.type,
          size: file.size,
          storage_path: filePath,
        })
        .select()
        .single();

      if (dbError) throw dbError;

      const newFile = dbFileToFile(data);
      setProjectFiles(prev => [newFile, ...prev]);

      // Update project's updated_at
      await supabase.from('projects').update({}).eq('id', projectId);
      setProjects(prev =>
        prev.map(p => p.id === projectId ? { ...p, updatedAt: new Date().toISOString() } : p)
      );

      toast.success(`Uploaded ${file.name}`, { id: toastId });

      // 3. Trigger AI Processing
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const fileId = (data as any).id;
      try {
        // Set to processing immediately
        setProjectFiles(prev => prev.map(f => f.id === fileId ? { ...f, aiStatus: 'processing' } : f));
        const apiBaseUrl =
          env.VITE_API_BASE_URL || "https://mackinac-backend-production.up.railway.app";
        const response = await researchFetch(`${apiBaseUrl}/projects/${projectId}/files/process`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            storage_path: filePath,
            file_type: file.type || (file.name.endsWith('.md') ? 'text/markdown' : 'application/octet-stream'),
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.detail || 'Failed to process file with AI');
        }

        toast.success(`AI text generated for ${file.name}`);

        // Refresh project data to get the new ai_text
        await refreshProjects();

      } catch (aiError: unknown) {
        const errorMessage = aiError instanceof Error ? aiError.message : String(aiError);
        console.error('AI Processing error:', aiError);
        setProjectFiles(prev => prev.map(f => f.id === fileId ? { ...f, aiStatus: 'failed' } : f));
        toast.error(`AI processing failed for ${file.name}: ${errorMessage}`);
      }
    } catch (error) {
      console.error('Error uploading file:', error);
      toast.error(`Failed to upload ${file.name}`, { id: toastId });
    }
  };

  const getProjectFiles = (projectId: string): ProjectFile[] => {
    return projectFiles.filter(f => f.projectId === projectId);
  };

  const getProjectScreenshots = (projectId: string): ScreenshotFile[] => {
    return screenshotFiles.filter(s => s.projectId === projectId);
  };

  const deleteProjectFile = async (fileId: string) => {
    if (!user) return;

    try {
      const fileToDelete = projectFiles.find(f => f.id === fileId);
      if (!fileToDelete) return;

      // 1. Delete from Storage
      const { error: storageError } = await supabase.storage
        .from(PROJECT_FILES_STORAGE_BUCKET)
        .remove([fileToDelete.storagePath]);

      if (storageError) throw storageError;

      // 2. Delete from DB
      const { error: dbError } = await supabase
        .from(PROJECT_FILES_DB_TABLE as any)
        .delete()
        .eq('id', fileId);

      if (dbError) throw dbError;

      setProjectFiles(prev => prev.filter(f => f.id !== fileId));
      toast.success("File deleted");
    } catch (error) {
      console.error('Error deleting file:', error);
      toast.error("Failed to delete file");
    }
  };

  const downloadProjectFile = async (fileId: string) => {
    try {
      const file = projectFiles.find(f => f.id === fileId);
      if (!file) {
        toast.error("File not found");
        return;
      }

      const { data, error } = await supabase.storage
        .from(PROJECT_FILES_STORAGE_BUCKET)
        .download(file.storagePath);

      if (error) throw error;

      // Create a link to trigger download
      const url = window.URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', file.name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error downloading file:', error);
      toast.error("Failed to download file");
    }
  };

  const refreshProjects = async () => {
    await fetchProjectData();
  };

  return (
    <ProjectsContext.Provider
      value={{
        projects,
        documents,
        linkedDocuments,
        projectLinks,
        projectNotes,
        projectFiles,
        screenshotFiles,
        isLoading,
        createProject,
        updateProject,
        toggleProjectStar,
        getStarredProjects,
        deleteProject,
        getProject,
        getProjectDocuments,
        createDocument,
        updateDocument,
        deleteDocument,
        getDocument,
        addChatMessage,
        addDocumentVersion,
        applyRemoteDocumentUpdate,
        addLinkedDocument,
        removeLinkedDocument,
        getProjectLinkedDocuments,
        isScopeLinked,
        addProjectLink,
        updateProjectLink,
        removeProjectLink,
        getProjectLinks,
        createNote,
        updateNote,
        deleteNote,
        getProjectNotes,
        uploadProjectFile,
        deleteProjectFile,
        getProjectFiles,
        downloadProjectFile,
        getProjectScreenshots,
        refreshProjects,
        syncProjectResources,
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
