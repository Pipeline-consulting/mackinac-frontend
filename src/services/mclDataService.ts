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
  private readonly INITIAL_LOAD_SIZE = 100; // API limit is 100
  private readonly PAGE_SIZE = 100; // Documents per page load
  private readonly SEARCH_DEBOUNCE = 500;
  private searchTimeout: NodeJS.Timeout | null = null;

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

  // Load initial data (first batch)
  async loadInitialData(): Promise<{ chapters: MCLChapter[]; hasMore: boolean; totalPages: number }> {
    const cacheKey = 'initial';
    
    if (this.isCacheValid(cacheKey)) {
      const cached = this.cache.get(cacheKey)!;
      return { 
        chapters: cached.data, 
        hasMore: (cached as any).hasMore || false,
        totalPages: (cached as any).totalPages || 1
      };
    }

    try {
      const sourceId = await this.findMCLSource();
      
      if (!sourceId) {
        throw new Error('MCL source not found. Please check if the Michigan Compiled Laws source is available.');
      }

      const response = await api.getSourceDocuments(sourceId, 1, this.INITIAL_LOAD_SIZE);
      
      if (!response || !response.documents) {
        throw new Error('Invalid response from API. Please try again.');
      }

      const documents = response.documents || [];
      
      if (documents.length === 0) {
        throw new Error('No documents found in the MCL source.');
      }

      const hierarchyData = this.groupIntoHierarchy(documents);
      
      const hasMore = response.has_more || false;
      const totalPages = Math.ceil((response.total_count || documents.length) / this.PAGE_SIZE);

      // Cache the result
      this.cache.set(cacheKey, {
        data: hierarchyData,
        timestamp: Date.now(),
        hasMore,
        totalPages
      } as any);

      return { chapters: hierarchyData, hasMore, totalPages };
    } catch (error) {
      console.error('Error loading initial MCL data:', error);
      
      // Provide more specific error messages
      if (error.message?.includes('422') || error.message?.includes('Unprocessable')) {
        throw new Error('Request size too large. Please try again with a smaller page size.');
      }
      
      if (error.message?.includes('404') || error.message?.includes('Not Found')) {
        throw new Error('MCL data source not found. Please check the source configuration.');
      }
      
      if (error.message?.includes('network') || error.message?.includes('fetch')) {
        throw new Error('Network error. Please check your connection and try again.');
      }
      
      throw new Error(`Failed to load MCL data: ${error.message || 'Unknown error'}`);
    }
  }

  // Load specific page of data
  async loadPage(page: number): Promise<{ chapters: MCLChapter[]; hasMore: boolean; totalPages: number }> {
    const cacheKey = `page-${page}`;
    
    if (this.isCacheValid(cacheKey)) {
      const cached = this.cache.get(cacheKey)!;
      return { 
        chapters: cached.data, 
        hasMore: (cached as any).hasMore || false,
        totalPages: (cached as any).totalPages || 1
      };
    }

    try {
      const sourceId = await this.findMCLSource();
      
      if (!sourceId) {
        throw new Error('MCL source not found');
      }

      const response = await api.getSourceDocuments(sourceId, page, this.PAGE_SIZE);
      
      if (!response || !response.documents) {
        throw new Error('Invalid response from API');
      }

      const documents = response.documents || [];
      const hierarchyData = this.groupIntoHierarchy(documents);
      
      const hasMore = response.has_more || false;
      const totalPages = Math.ceil((response.total_count || documents.length) / this.PAGE_SIZE);

      // Cache the result
      this.cache.set(cacheKey, {
        data: hierarchyData,
        timestamp: Date.now(),
        hasMore,
        totalPages
      } as any);

      return { chapters: hierarchyData, hasMore, totalPages };
    } catch (error) {
      console.error('Error loading MCL page data:', error);
      
      if (error.message?.includes('422') || error.message?.includes('Unprocessable')) {
        throw new Error('Request size too large. Please try again.');
      }
      
      throw new Error(`Failed to load page ${page}: ${error.message || 'Unknown error'}`);
    }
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
      const { chapters } = await this.loadInitialData();
      return {
        totalChapters: chapters.length,
        totalActs: chapters.reduce((sum, chapter) => sum + chapter.acts.length, 0),
        totalStatutes: chapters.reduce((sum, chapter) => sum + chapter.totalStatutes, 0)
      };
    } catch (error) {
      console.error('Error getting MCL statistics:', error);
      return { totalChapters: 0, totalActs: 0, totalStatutes: 0 };
    }
  }

  // Clear cache
  clearCache(): void {
    this.cache.clear();
  }
}

// Export singleton instance
export const mclDataService = new MCLDataService();