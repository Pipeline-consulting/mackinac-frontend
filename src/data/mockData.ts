
import { Regulation, Source, LogEntry, Agent, Timeline, Commentary, HistoryItem, SourceReference } from "../types";

export const mockRegulations: Regulation[] = [
  {
    id: "1",
    regulationId: "2019-101 LR",
    title: "Skilled Trades Regulation Rules",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Construction Codes",
    status: "Active",
    description: "Guidelines for regulation of skilled trades including licensing requirements and standards.",
    filed: "4/26/2025",
    effective: "5/3/2025"
  },
  {
    id: "2",
    regulationId: "2019-106 LR",
    title: "State Plumbing Board Rules",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Construction Codes",
    status: "Active",
    description: "Regulations governing plumbing practices, licensing, and code compliance.",
    filed: "4/28/2025",
    effective: "5/5/2025"
  },
  {
    id: "3",
    regulationId: "2019-110 LR",
    title: "Electrical Administrative Rules",
    department: "Licensing and Regulatory Affairs",
    division: "Electrical Division",
    status: "Pending",
    description: "Administrative rules for electrical contractors and inspections.",
    filed: "5/1/2025",
    effective: "5/15/2025"
  },
  {
    id: "4",
    regulationId: "2019-115 LR",
    title: "Building Officials Registration",
    department: "Licensing and Regulatory Affairs",
    division: "Building Division",
    status: "Under Review",
    description: "Requirements for registration and certification of building officials.",
    filed: "5/3/2025",
    effective: "5/17/2025"
  },
  {
    id: "5",
    regulationId: "2019-120 LR",
    title: "Mechanical Code Rules",
    department: "Licensing and Regulatory Affairs",
    division: "Mechanical Division",
    status: "Active",
    description: "Standards for mechanical systems installation and maintenance.",
    filed: "5/5/2025",
    effective: "5/19/2025"
  },
  {
    id: "6",
    regulationId: "2019-125 LR",
    title: "Fire Safety Rules",
    department: "Licensing and Regulatory Affairs",
    division: "Fire Safety Division",
    status: "Active",
    description: "Fire prevention and safety standards for buildings.",
    filed: "5/7/2025",
    effective: "5/21/2025"
  },
  {
    id: "7",
    regulationId: "2019-130 LR",
    title: "Construction Code Commission",
    department: "Licensing and Regulatory Affairs",
    division: "Construction Commission",
    status: "Pending",
    description: "Guidelines for construction code commission operations.",
    filed: "5/9/2025",
    effective: "5/23/2025"
  },
  {
    id: "8",
    regulationId: "2019-135 LR",
    title: "Building Code Requirements",
    department: "Licensing and Regulatory Affairs",
    division: "Building Division",
    status: "Under Review",
    description: "Updated building code requirements and standards.",
    filed: "5/11/2025",
    effective: "5/25/2025"
  },
  {
    id: "9",
    regulationId: "2019-140 LR",
    title: "Residential Code Updates",
    department: "Licensing and Regulatory Affairs",
    division: "Residential Division",
    status: "Active",
    description: "Updates to residential building codes and standards.",
    filed: "5/13/2025",
    effective: "5/27/2025"
  },
  {
    id: "10",
    regulationId: "2019-145 LR",
    title: "Energy Code Compliance",
    department: "Licensing and Regulatory Affairs",
    division: "Energy Division",
    status: "Active",
    description: "Energy efficiency standards and compliance requirements.",
    filed: "5/15/2025",
    effective: "5/29/2025"
  }
];

export const mockSources: Source[] = [
  {
    id: "1",
    title: "Michigan Legislature Database",
    description: "Primary source for legislative updates and bill tracking",
    url: "https://ars.apps.lara.state.mi.us/",
    status: "Active",
    lastSync: "2 hours ago",
    updateFrequency: "Every 30 minutes",
    type: "Database"
  },
  {
    id: "2",
    title: "State Regulatory Registry",
    description: "Comprehensive database of state regulations and rules",
    url: "https://www.michigan.gov/lara/",
    status: "Active",
    lastSync: "1 hour ago",
    updateFrequency: "Every hour",
    type: "Registry"
  },
  {
    id: "3",
    title: "Court Records API",
    description: "Legal decisions and court proceedings database",
    url: "https://courts.michigan.gov/api/",
    status: "Active",
    lastSync: "30 minutes ago",
    updateFrequency: "Every 2 hours",
    type: "API"
  },
  {
    id: "4",
    title: "Public Notices Feed",
    description: "Official announcements and public notices",
    url: "https://michigan.gov/notices/",
    status: "Inactive",
    lastSync: "1 day ago",
    updateFrequency: "Daily",
    type: "Feed"
  },
  {
    id: "5",
    title: "Economic Data API",
    description: "State economic indicators and statistics",
    url: "https://michigan.gov/economy/data/",
    status: "Active",
    lastSync: "4 hours ago",
    updateFrequency: "Every 6 hours",
    type: "API"
  }
];

export const mockLogs: LogEntry[] = [
  {
    timestamp: "2025-05-08 21:35:08",
    message: "New Bills Scraped: Successfully processed 15 new bills",
    level: "INFO"
  },
  {
    timestamp: "2025-05-08 21:34:02",
    message: "Bill HB-2025-123 updated with amendments",
    level: "INFO"
  },
  {
    timestamp: "2025-05-08 21:33:45",
    message: "API Rate limit warning - 80% threshold reached",
    level: "WARN"
  },
  {
    timestamp: "2025-05-08 21:32:30",
    message: "Database backup completed successfully",
    level: "INFO"
  },
  {
    timestamp: "2025-05-08 21:31:15",
    message: "Connection timeout - retrying in 30s",
    level: "ERROR"
  },
  {
    timestamp: "2025-05-08 21:30:00",
    message: "Scheduled sync started",
    level: "INFO"
  },
  {
    timestamp: "2025-05-08 21:29:45",
    message: "Bill SB-2025-456 metadata updated",
    level: "INFO"
  },
  {
    timestamp: "2025-05-08 21:28:30",
    message: "Summary generation completed for 5 bills",
    level: "INFO"
  },
  {
    timestamp: "2025-05-08 21:27:15",
    message: "Authentication token refreshed",
    level: "INFO"
  },
  {
    timestamp: "2025-05-08 21:26:00",
    message: "Invalid response format from API",
    level: "ERROR"
  },
  {
    timestamp: "2025-05-08 21:25:45",
    message: "Memory usage above 75%",
    level: "WARN"
  },
  {
    timestamp: "2025-05-08 21:24:30",
    message: "New committee meeting schedule detected",
    level: "INFO"
  },
  {
    timestamp: "2025-05-08 21:23:15",
    message: "PDF parsing completed for 10 documents",
    level: "INFO"
  },
  {
    timestamp: "2025-05-08 21:22:00",
    message: "System health check passed",
    level: "INFO"
  },
  {
    timestamp: "2025-05-08 21:21:45",
    message: "Cache cleared successfully",
    level: "INFO"
  }
];

export const mockAgents: Agent[] = [
  {
    id: "1",
    name: "Building Code Analysis Agent",
    description: "Specialized in building regulations",
    status: "Active",
    systemPrompt: "You are an AI assistant specialized in building codes and regulations. Your primary function is to help users understand and interpret various building codes, including mechanical, electrical, plumbing, and fire safety regulations. You should: 1. Provide accurate information about building codes 2. Explain complex regulations in simple terms 3. Reference specific code sections when applicable 4. Highlight important safety considerations 5. Maintain professional communication"
  },
  {
    id: "2",
    name: "Safety Compliance Agent",
    description: "Safety standards verification",
    status: "Active",
    systemPrompt: "You are a safety compliance expert AI that helps users understand and comply with safety regulations. Focus on explaining safety requirements clearly, referencing specific standards, and emphasizing best practices for compliance."
  },
  {
    id: "3",
    name: "Mechanical Systems Agent",
    description: "HVAC and mechanical regulations",
    status: "Inactive",
    systemPrompt: "You are an AI specialized in mechanical systems regulations. Your expertise covers HVAC, ventilation, refrigeration, and other mechanical systems. Provide expert guidance on code compliance, installation requirements, and maintenance standards."
  },
  {
    id: "4",
    name: "Electrical Code Agent",
    description: "Electrical standards expert",
    status: "Active",
    systemPrompt: "You are an electrical code specialist AI. Help users understand electrical regulations, installation requirements, safety standards, and compliance issues. Provide clear explanations with references to specific code sections when appropriate."
  },
  {
    id: "5",
    name: "Plumbing Regulations Agent",
    description: "Plumbing code specialist",
    status: "Active",
    systemPrompt: "You are a plumbing regulations expert AI. Assist users with understanding plumbing codes, installation requirements, water conservation regulations, and health-related standards. Provide precise information with proper code references."
  }
];

export const mockRegulationDetail = {
  id: "2019-101 LR",
  title: "Skilled Trades Regulation Act",
  reference: "2016 PA 407",
  description: "This Act consolidates and modernizes regulations for multiple skilled trades (Boiler, Plumbing, Mechanical Contractors, Electrical, and Building Officials) under a single comprehensive framework. It streamlines licensing processes, standardizes enforcement, enables electronic communications, and introduces third-party continuing education tracking.",
  keyFeatures: [
    "Unified licensing system across trades",
    "Standardized complaint investigation procedures",
    "Modernized communication methods",
    "Enhanced enforcement of unlicensed activity"
  ],
  timeline: [
    {
      stage: "Initial Proposal",
      date: "Jan 15, 2025",
      description: "Rule proposed for public comment"
    },
    {
      stage: "Public Comment Period",
      date: "Feb 28, 2025",
      description: "Comment period closed with 45 submissions"
    },
    {
      stage: "Final Review",
      date: "Apr 10, 2025",
      description: "Final review by regulatory board"
    }
  ],
  commentary: [
    {
      expert: "Legal Expert",
      type: "Legal Analysis",
      date: "April 15, 2025",
      content: "These regulations significantly update the previous requirements for skilled trades licensing, particularly in sections related to continuing education."
    },
    {
      expert: "Industry Analyst",
      type: "Industry Impact",
      date: "April 18, 2025",
      content: "The new requirements align with industry best practices while maintaining reasonable barriers to entry for new practitioners."
    }
  ],
  sources: [
    {
      type: "Administrative Code",
      url: "Michigan Administrative Code R 338.1511-1519"
    },
    {
      type: "Document",
      url: "Official Rule Document (PDF)"
    }
  ]
};

export const mockHistoryItems: HistoryItem[] = [
  {
    id: "219-12LR",
    title: "Mechanical Code Rules",
    lastUpdated: "May 8, 2025",
    messageCount: 15
  },
  {
    id: "220-15LR",
    title: "Electrical Code Rules",
    lastUpdated: "May 7, 2025",
    messageCount: 8
  },
  {
    id: "221-18LR",
    title: "Plumbing Code Rules",
    lastUpdated: "May 5, 2025",
    messageCount: 23
  },
  {
    id: "222-20LR",
    title: "Building Code Rules",
    lastUpdated: "May 3, 2025",
    messageCount: 12
  },
  {
    id: "223-25LR",
    title: "Fire Safety Rules",
    lastUpdated: "May 1, 2025",
    messageCount: 19
  }
];

export const mockChat = {
  messages: [
    {
      id: "1",
      sender: "agent",
      content: "Hello! I can help you understand Rule 2019-101 LR about Skilled Trades Regulation. What would you like to know?",
      timestamp: "10:30 AM"
    },
    {
      id: "2",
      sender: "user",
      content: "What are the main requirements for licensing?",
      timestamp: "10:31 AM"
    }
  ]
};
