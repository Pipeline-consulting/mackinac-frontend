import { Regulation, Source, LogEntry, Agent, Timeline, Commentary, HistoryItem, SourceReference } from "../types";

export const mockRegulations: Regulation[] = [
  {
    id: "1",
    regulationId: "2019-138 LR",
    title: "Elevator",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Construction Codes",
    status: "Active",
    description: "Guidelines for elevator installation, maintenance, and safety standards.",
    filed: "3/29/2023",
    effective: "6/27/2023"
  },
  {
    id: "2",
    regulationId: "2020-2 HS",
    title: "Child Placing Agencies",
    department: "Health and Human Services",
    division: "Children's Services Agency",
    status: "Active",
    description: "Regulatory framework for agencies involved in child placement and adoption services.",
    filed: "6/26/2023",
    effective: "6/26/2023"
  },
  {
    id: "3",
    regulationId: "2020-3 HS",
    title: "Licensing Rules for Foster Family Homes and Foster Family Group Homes",
    department: "Health and Human Services",
    division: "Children's Services Agency",
    status: "Active",
    description: "Licensing requirements and standards for foster homes and foster group homes.",
    filed: "6/9/2023",
    effective: "6/16/2023"
  },
  {
    id: "4",
    regulationId: "2020-11 TY",
    title: "Fantasy Contests",
    department: "Treasury",
    division: "Michigan Gaming Control Board",
    status: "Active",
    description: "Regulations governing fantasy sports contests and similar gaming activities.",
    filed: "10/11/2023",
    effective: "10/11/2023"
  },
  {
    id: "5",
    regulationId: "2020-110 LE",
    title: "Unemployment Insurance Appeals Commission General Rules",
    department: "Labor and Economic Opportunity",
    division: "Unemployment Insurance Agency",
    status: "Pending",
    description: "Procedural rules for appeals to the Unemployment Insurance Appeals Commission.",
    filed: "Pending",
    effective: "Pending"
  },
  {
    id: "6",
    regulationId: "2021-1 LE",
    title: "Business Enterprise Program Promulgated Rules",
    department: "Labor and Economic Opportunity",
    division: "Bureau of Services for Blind Persons",
    status: "Pending",
    description: "Rules for the Business Enterprise Program serving visually impaired entrepreneurs.",
    filed: "Pending",
    effective: "Pending"
  },
  {
    id: "7",
    regulationId: "2021-40 LR",
    title: "Dentistry - General Rules",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Professional Licensing",
    status: "Active",
    description: "Professional standards and requirements for dentistry practice.",
    filed: "10/2/2023",
    effective: "10/2/2023"
  },
  {
    id: "8",
    regulationId: "2021-42 HS",
    title: "Schedule of Monetary Civil Penalties for Violations of MDHHS Orders and Rules",
    department: "Health and Human Services",
    division: "Policy and Legislative",
    status: "Pending",
    description: "Framework for civil penalties associated with violations of health department rules.",
    filed: "Pending",
    effective: "Pending"
  },
  {
    id: "9",
    regulationId: "2021-48 LR",
    title: "Construction Code - Part 10. Michigan Uniform Energy Code",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Construction Codes",
    status: "Under Review",
    description: "Energy conservation requirements for building construction in Michigan.",
    filed: "5/1/2025",
    effective: "8/29/2025"
  },
  {
    id: "10",
    regulationId: "2021-49 LR",
    title: "Construction Code - Part 10a. Michigan Energy Code",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Construction Codes",
    status: "Under Review",
    description: "Supplementary energy efficiency standards for construction in Michigan.",
    filed: "12/23/2024",
    effective: "4/22/2025"
  },
  {
    id: "11",
    regulationId: "2021-51 LR",
    title: "Pharmacy - Pharmacist Continuing Education",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Professional Licensing",
    status: "Active",
    description: "Continuing education requirements for licensed pharmacists.",
    filed: "6/26/2023",
    effective: "6/26/2023"
  },
  {
    id: "12",
    regulationId: "2021-73 LR",
    title: "Speech-Language Pathology – General Rules",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Professional Licensing",
    status: "Under Review",
    description: "Standards and requirements for speech-language pathology practice.",
    filed: "5/7/2025",
    effective: "5/7/2025"
  },
  {
    id: "13",
    regulationId: "2021-75 NR",
    title: "Commercial Forests",
    department: "Natural Resources",
    division: "Forest Resource Division",
    status: "Active",
    description: "Regulations for commercial forestry operations and sustainable practices.",
    filed: "11/6/2023",
    effective: "11/6/2023"
  },
  {
    id: "14",
    regulationId: "2021-84 LR",
    title: "Michigan Office of Administrative Hearings and Rules Administrative Hearing Rules",
    department: "Licensing and Regulatory Affairs",
    division: "Michigan Office Of Administrative Hearings and Rules",
    status: "Active",
    description: "Procedures for administrative hearings conducted by state agencies.",
    filed: "9/29/2023",
    effective: "9/29/2023"
  },
  {
    id: "15",
    regulationId: "2021-89 CR",
    title: "Organization, Practice, And Procedure",
    department: "Civil Rights",
    division: "Civil Rights Commission",
    status: "Active",
    description: "Rules governing the operations and procedures of the Civil Rights Commission.",
    filed: "5/16/2023",
    effective: "5/16/2023"
  },
  {
    id: "16",
    regulationId: "2021-90 LR",
    title: "Substance Use Disorder Service Programs",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Community and Health Systems",
    status: "Active",
    description: "Standards for substance use disorder treatment and prevention services.",
    filed: "6/26/2023",
    effective: "6/26/2023"
  },
  {
    id: "17",
    regulationId: "2021-93 LR",
    title: "Central Fill Pharmacies",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Professional Licensing",
    status: "Active",
    description: "Regulations for pharmacies that fill prescriptions for other pharmacies.",
    filed: "5/19/2023",
    effective: "5/19/2023"
  },
  {
    id: "18",
    regulationId: "2021-99 LR",
    title: "Carnival and Amusement Safety",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Construction Codes",
    status: "Active",
    description: "Safety standards for carnival rides and amusement attractions.",
    filed: "3/20/2024",
    effective: "3/20/2024"
  },
  {
    id: "19",
    regulationId: "2022-2 LR",
    title: "Pharmacy Technicians",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Professional Licensing",
    status: "Active",
    description: "Requirements for certification and practice of pharmacy technicians.",
    filed: "10/2/2023",
    effective: "10/2/2023"
  },
  {
    id: "20",
    regulationId: "2022-6 LR",
    title: "Pharmacy - Controlled Substances",
    department: "Licensing and Regulatory Affairs",
    division: "Bureau of Professional Licensing",
    status: "Active",
    description: "Rules governing the handling of controlled substances in pharmacy settings.",
    filed: "5/28/2024",
    effective: "5/28/2024"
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
