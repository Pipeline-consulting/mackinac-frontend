export interface AgentVersion {
  id: string;
  version: number;
  timestamp: Date;
  name: string;
  description: string;
  instructions: string;
  isCurrent?: boolean;
  isPublished?: boolean;
}