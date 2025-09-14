import { AgentVersion } from '../types/version';

const MAX_VERSIONS = 10;

export const versionControl = {
  // Get all versions for an agent
  getVersions: (agentId: string): AgentVersion[] => {
    try {
      const stored = localStorage.getItem(`agent_versions_${agentId}`);
      if (!stored) return [];
      
      const versions = JSON.parse(stored).map((v: any) => ({
        ...v,
        timestamp: new Date(v.timestamp)
      }));
      
      return versions.sort((a: AgentVersion, b: AgentVersion) => 
        b.timestamp.getTime() - a.timestamp.getTime()
      );
    } catch (error) {
      console.error('Error loading versions:', error);
      return [];
    }
  },

  // Save a new version
  saveVersion: (agentId: string, name: string, description: string, instructions: string): void => {
    try {
      const versions = versionControl.getVersions(agentId);
      const nextVersion = versions.length > 0 ? Math.max(...versions.map(v => v.version)) + 1 : 1;
      
      const newVersion: AgentVersion = {
        id: `version_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        version: nextVersion,
        timestamp: new Date(),
        name,
        description,
        instructions,
        isPublished: false
      };

      const updatedVersions = [newVersion, ...versions].slice(0, MAX_VERSIONS);
      
      localStorage.setItem(`agent_versions_${agentId}`, JSON.stringify(updatedVersions));
    } catch (error) {
      console.error('Error saving version:', error);
    }
  },

  // Publish a version
  publishVersion: (agentId: string, versionId: string): void => {
    try {
      const versions = versionControl.getVersions(agentId);
      const updatedVersions = versions.map(v => ({
        ...v,
        isPublished: v.id === versionId
      }));
      
      localStorage.setItem(`agent_versions_${agentId}`, JSON.stringify(updatedVersions));
    } catch (error) {
      console.error('Error publishing version:', error);
    }
  },

  // Get the currently published version
  getPublishedVersion: (agentId: string): AgentVersion | null => {
    const versions = versionControl.getVersions(agentId);
    return versions.find(v => v.isPublished) || null;
  },

  // Get a specific version
  getVersion: (agentId: string, versionId: string): AgentVersion | null => {
    const versions = versionControl.getVersions(agentId);
    return versions.find(v => v.id === versionId) || null;
  },

  // Format timestamp for display
  formatTimestamp: (timestamp: Date): string => {
    return timestamp.toLocaleString('en-US', {
      month: 'numeric',
      day: 'numeric', 
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  },

  // Get relative time
  getRelativeTime: (timestamp: Date): string => {
    const now = new Date();
    const diffMs = now.getTime() - timestamp.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minute${diffMins === 1 ? '' : 's'} ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
    
    return versionControl.formatTimestamp(timestamp);
  }
};