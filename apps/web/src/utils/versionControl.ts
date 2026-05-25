import { AgentVersion } from '../types/version';
import { formatVersionTimestamp, getRelativeVersionTime } from './dateUtils';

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

  // Format timestamp for display (uses centralized utility)
  formatTimestamp: formatVersionTimestamp,

  // Get relative time (uses centralized utility)
  getRelativeTime: getRelativeVersionTime
};