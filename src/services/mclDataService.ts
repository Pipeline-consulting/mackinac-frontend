import { MCLChapter, MCLAct, MCLStatute } from "@/types";
import { api } from "@/lib/api";

interface APIDocument {
  id: string;
  title: string;
  content: any;
  ai_summary: string;
  source_url: string;
  created_at: string;
  updated_at: string;
}

interface CacheEntry {
  data: MCLChapter[];
  timestamp: number;
  searchQuery?: string;
}

class MCLDataService {
  private cache = new Map<string, CacheEntry>();
  private mclSourceId: string | null = null;
  private readonly CACHE_DURATION = 5 * 60 * 1000; // 5 minutes
  private readonly INITIAL_LOAD_SIZE = 500; // Load more documents to get all chapters
  private readonly PAGE_SIZE = 100; // Documents per page load
  private readonly CHAPTERS_PER_PAGE = 10; // Fixed number of chapters per page
  private readonly SEARCH_DEBOUNCE = 500;
  private searchTimeout: NodeJS.Timeout | null = null;
  private allChapters: MCLChapter[] = []; // Cache for all chapter metadata

  // Find MCL source by name
  private async findMCLSource(): Promise<string> {
    if (this.mclSourceId) return this.mclSourceId;

    try {
      const sources = await api.getSources();
      const mclSource = sources.find(source => 
        source.name.toLowerCase().includes('michigan compiled laws') ||
        source.name.toLowerCase().includes('mcl')
      );
      
      if (!mclSource) {
        throw new Error('Michigan Compiled Laws source not found');
      }

      this.mclSourceId = mclSource.id;
      return this.mclSourceId;
    } catch (error) {
      console.error('Error finding MCL source:', error);
      throw error;
    }
  }

  // Transform API document to MCL structure
  private transformDocument(doc: APIDocument): { chapter: string; act: string; statute: MCLStatute } {
    const content = doc.content || {};
    
    // Extract chapter, act, and section information
    const chapter = content.chapter || 'Unknown';
    const actInfo = content.act_info || {};
    const actDocument = actInfo.act_document || 'Unknown Act';
    const sectionNumber = content.section_number || doc.id;
    
    // Create statute object
    const statute: MCLStatute = {
      id: doc.id,
      number: sectionNumber,
      title: doc.title || 'Untitled',
      preview: doc.ai_summary || doc.title || 'No preview available',
      content: content.text || 'Content not available',
      effectiveDate: content.effective_date || doc.created_at,
      lastModified: doc.updated_at
    };

    return {
      chapter,
      act: actDocument,
      statute
    };
  }

  // Group documents into hierarchical structure
  private groupIntoHierarchy(documents: APIDocument[]): MCLChapter[] {
    const chapterMap = new Map<string, {
      acts: Map<string, MCLAct>;
      info: { title: string; description: string; number: string; }
    }>();

    // Process each document
    documents.forEach(doc => {
      const { chapter, act, statute } = this.transformDocument(doc);
      
      // Initialize chapter if not exists
      if (!chapterMap.has(chapter)) {
        const chapterNum = chapter.replace(/^Chapter\s*/i, '').split(':')[0].trim();
        const chapterTitle = chapter.includes(':') ? chapter.split(':')[1].trim() : chapter;
        
        chapterMap.set(chapter, {
          acts: new Map<string, MCLAct>(),
          info: {
            number: chapterNum,
            title: chapterTitle,
            description: `Laws related to ${chapterTitle.toLowerCase()}`
          }
        });
      }

      const chapterData = chapterMap.get(chapter)!;

      // Initialize act if not exists
      if (!chapterData.acts.has(act)) {
        const actMatch = act.match(/Act (\d+) of (\d+)/i);
        const actNumber = actMatch ? actMatch[1] : '0';
        const actYear = actMatch ? parseInt(actMatch[2]) : new Date().getFullYear();
        
        const newAct: MCLAct = {
          id: `act-${actNumber}-${actYear}`,
          number: actNumber,
          year: actYear,
          title: act,
          description: `Provisions of ${act}`,
          statutes: [],
          statuteRange: '',
          sectionCount: 0
        };

        chapterData.acts.set(act, newAct);
      }

      // Add statute to act
      chapterData.acts.get(act)!.statutes.push(statute);
    });

    // Convert to final structure
    const chapters: MCLChapter[] = [];
    
    chapterMap.forEach((chapterData, chapterKey) => {
      const acts = Array.from(chapterData.acts.values());
      
      // Calculate statute ranges and counts for each act
      acts.forEach(act => {
        act.sectionCount = act.statutes.length;
        if (act.statutes.length > 0) {
          const sections = act.statutes.map(s => s.number).sort();
          act.statuteRange = sections.length === 1 
            ? sections[0] 
            : `${sections[0]}-${sections[sections.length - 1]}`;
        }
      });

      const totalStatutes = acts.reduce((sum, act) => sum + act.statutes.length, 0);

      chapters.push({
        id: `chapter-${chapterData.info.number}`,
        number: chapterData.info.number,
        title: chapterData.info.title,
        description: chapterData.info.description,
        acts,
        totalStatutes
      });
    });

    return chapters.sort((a, b) => parseInt(a.number) - parseInt(b.number));
  }

  // Check if cache is valid
  private isCacheValid(cacheKey: string): boolean {
    const entry = this.cache.get(cacheKey);
    if (!entry) return false;
    
    return Date.now() - entry.timestamp < this.CACHE_DURATION;
  }

  // Load all chapters metadata (lightweight initial load)
  private async loadAllChaptersMetadata(): Promise<void> {
    if (this.allChapters.length > 0) return; // Already loaded

    try {
      const sourceId = await this.findMCLSource();
      
      if (!sourceId) {
        throw new Error('MCL source not found. Please check if the Michigan Compiled Laws source is available.');
      }

      // Load enough documents to get all unique chapters
      const response = await api.getSourceDocuments(sourceId, 1, this.INITIAL_LOAD_SIZE);
      
      if (!response || !response.documents) {
        throw new Error('Invalid response from API. Please try again.');
      }

      const documents = response.documents || [];
      
      if (documents.length === 0) {
        throw new Error('No documents found in the MCL source.');
      }

      this.allChapters = this.groupIntoHierarchy(documents);
    } catch (error) {
      console.error('Error loading chapter metadata:', error);
      throw error;
    }
  }

  // Load initial data (first page of chapters)
  async loadInitialData(): Promise<{ chapters: MCLChapter[]; hasMore: boolean; totalPages: number }> {
    await this.loadAllChaptersMetadata();
    return this.loadChapterPage(1);
  }

  // Load specific page of chapters (chapter-based pagination)
  async loadChapterPage(page: number): Promise<{ chapters: MCLChapter[]; hasMore: boolean; totalPages: number }> {
    const cacheKey = `chapter-page-${page}`;
    
    if (this.isCacheValid(cacheKey)) {
      const cached = this.cache.get(cacheKey)!;
      return { 
        chapters: cached.data, 
        hasMore: (cached as any).hasMore || false,
        totalPages: (cached as any).totalPages || 1
      };
    }

    await this.loadAllChaptersMetadata();

    const startIndex = (page - 1) * this.CHAPTERS_PER_PAGE;
    const endIndex = startIndex + this.CHAPTERS_PER_PAGE;
    const pageChapters = this.allChapters.slice(startIndex, endIndex);
    
    const totalPages = Math.ceil(this.allChapters.length / this.CHAPTERS_PER_PAGE);
    const hasMore = page < totalPages;

    // Cache the result
    this.cache.set(cacheKey, {
      data: pageChapters,
      timestamp: Date.now(),
      hasMore,
      totalPages
    } as any);

    return { 
      chapters: pageChapters, 
      hasMore, 
      totalPages 
    };
  }

  // Legacy method for backward compatibility (now uses chapter-based pagination)
  async loadPage(page: number): Promise<{ chapters: MCLChapter[]; hasMore: boolean; totalPages: number }> {
    return this.loadChapterPage(page);
  }

  // Load more data for specific chapter/act
  async loadMoreData(page: number = 2, pageSize: number = 50): Promise<MCLChapter[]> {
    try {
      const sourceId = await this.findMCLSource();
      const response = await api.getSourceDocuments(sourceId, page, pageSize);
      
      const documents = response.documents || [];
      return this.groupIntoHierarchy(documents);
    } catch (error) {
      console.error('Error loading more MCL data:', error);
      throw error;
    }
  }

  // Search MCL documents
  async searchDocuments(query: string): Promise<{ chapters: MCLChapter[]; hasMore: boolean; totalPages: number }> {
    if (!query.trim()) {
      return this.loadInitialData();
    }

    const cacheKey = `search:${query}`;
    
    if (this.isCacheValid(cacheKey)) {
      const cached = this.cache.get(cacheKey)!;
      return { 
        chapters: cached.data, 
        hasMore: (cached as any).hasMore || false,
        totalPages: (cached as any).totalPages || 1
      };
    }

    // Debounce search requests
    return new Promise((resolve, reject) => {
      if (this.searchTimeout) {
        clearTimeout(this.searchTimeout);
      }

      this.searchTimeout = setTimeout(async () => {
        try {
          const sourceId = await this.findMCLSource();
          const response = await api.searchSourceDocuments(sourceId, query, 1, 100); // API limit is 100
          
          const documents = response.documents || [];
          const hierarchyData = this.groupIntoHierarchy(documents);
          
          const hasMore = response.has_more || false;
          const totalPages = Math.ceil((response.total_count || documents.length) / this.PAGE_SIZE);

          // Cache the result
          this.cache.set(cacheKey, {
            data: hierarchyData,
            timestamp: Date.now(),
            searchQuery: query,
            hasMore,
            totalPages
          } as any);

          resolve({ chapters: hierarchyData, hasMore, totalPages });
        } catch (error) {
          console.error('Error searching MCL documents:', error);
          reject(error);
        }
      }, this.SEARCH_DEBOUNCE);
    });
  }

  // Get statistics
  async getStatistics(): Promise<{ totalChapters: number; totalActs: number; totalStatutes: number }> {
    try {
      await this.loadAllChaptersMetadata();
      return {
        totalChapters: this.allChapters.length,
        totalActs: this.allChapters.reduce((sum, chapter) => sum + chapter.acts.length, 0),
        totalStatutes: this.allChapters.reduce((sum, chapter) => sum + chapter.totalStatutes, 0)
      };
    } catch (error) {
      console.error('Error getting MCL statistics:', error);
      return { totalChapters: 0, totalActs: 0, totalStatutes: 0 };
    }
  }

  // Clear cache
  clearCache(): void {
    this.cache.clear();
    this.allChapters = []; // Also clear chapter metadata cache
  }
}

// Export singleton instance
export const mclDataService = new MCLDataService();