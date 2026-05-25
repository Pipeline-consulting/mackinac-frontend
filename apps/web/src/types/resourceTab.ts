import type { ProjectNote, ProjectFile } from "@/contexts/ProjectsContext";
import type { Highlight } from "@/contexts/HighlightsContext";

export type ResourceTabType =
  | "document"
  | "linkedDoc"
  | "archive"
  | "screenshot"
  | "note"
  | "highlight"
  | "pdf"
  | "candidateResource";

export interface CandidateResource {
  runId: string;
  resourceId: string;
  url: string;
  title: string;
  description?: string;
  status: "pending" | "approved" | "rejected";
}

export interface ResourceTab {
  id: string;
  type: ResourceTabType;
  title: string;
  documentId?: string;
  archiveId?: string;
  url?: string;
  screenshot?: { name: string; imageUrl: string };
  note?: ProjectNote | null;
  isNewNote?: boolean;
  highlight?: Highlight;
  pdfFile?: ProjectFile;
  candidate?: CandidateResource;
}
