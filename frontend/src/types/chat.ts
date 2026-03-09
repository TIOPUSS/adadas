export interface Contact {
    id: string;
    remoteJid?: string;
    name: string;
    avatar: string;
    lastMessage: string;
    unreadCount: number;
    timestamp: string;
    isVip?: boolean;
    isBotActive: boolean;
    conversationState?: string;
    status: 'bot' | 'human' | 'alert';
    lifecycleStatus: 'New' | 'Seeking' | 'Employed';
    type?: 'person' | 'company';
    sector?: string;
    tags?: string[];
    lastMessageStatus?: 'sent' | 'delivered' | 'read';
    sentiment?: 'positive' | 'neutral' | 'negative' | 'urgent';
    churnRisk?: boolean;
    department?: { id: string; name: string };
    assignedUser?: { id: string; name: string };
}

export interface Message {
    id: string;
    senderId: string;
    text: string;
    timestamp: string;
    type: 'sent' | 'received' | 'internal';
    isSystem?: boolean;
    status?: 'sent' | 'delivered' | 'read';
    mediaType?: 'image' | 'audio' | 'document' | 'video';
    mediaUrl?: string;
    mediaDuration?: string;
    mediaName?: string;
}

export interface ClientDetails {
    id: string;
    email: string;
    phone: string;
    company: string;
    status: 'Ativo' | 'Pendente' | 'Fechado';
    tags: string[];
    notes: string;
    score: number;
    internalName: string;
    since: string;
    area: string;
    aiAnalysis: string;
    analysisStatus: 'positive' | 'neutral' | 'improvement';
    resumeData?: ResumeData;
    resumeUrl?: string;
    resumeText?: string;
    avatar?: string;
    employmentStatus: 'New' | 'Seeking' | 'Employed';
    timeline?: TimelineEvent[];
}

export interface ResumeData {
    summary: string;
    experience: { role: string; company: string; duration: string; desc: string }[];
    education: { degree: string; school: string; year: string }[];
    skills: string[];
}

export interface TimelineEvent {
    date: string;
    event: string;
    type: 'contact' | 'transfer' | 'sale' | 'alert';
}

export interface CompanyProfileDetails extends ClientDetails {
    vacancies: JobVacancy[];
    contractValue: string;
}

export interface JobVacancy {
    id: string;
    title: string;
    status: 'Open' | 'Closed' | 'Draft';
    candidates: Candidate[];
    description?: string;
    requirements?: string[];
    salaryRange?: string;
}

export interface Candidate {
    id: string;
    name: string;
    avatar: string;
    score: number;
    status: 'Applied' | 'Screening' | 'Interview' | 'Offer' | 'Rejected' | 'Hired';
    appliedDate: string;
    aiAnalysis?: string;
    role: string;
    resumeUrl?: string;
    resumeText?: string;
}

export interface Employee {
    id: string;
    name: string;
    avatar: string;
    role: 'Agent' | 'Manager';
    status: 'Online' | 'Offline' | 'Busy';
    activeChats: number;
    efficiency: number;
    avgResponseTime: string;
    csat: number;
    ticketsClosed: number;
}

export interface CsatReview {
    id: string;
    clientName: string;
    avatar: string;
    rating: number;
    comment: string;
    date: string;
    tags?: string[];
}

export interface BotConfig {
    systemPrompt: string;
    temperature: number;
    model: string;
    isActive: boolean;
    knowledgeBase: string[];
}

export interface Sector {
    id: string;
    name: string;
    color: string;
    agentIds: string[];
    load: number;
    avgWaitTime: string;
    csat: number;
}

export interface FinancialTransaction {
    id: string;
    companyName: string;
    amount: number;
    status: 'Paid' | 'Pending' | 'Overdue';
    date: string;
    plan: 'Basic' | 'Pro' | 'Enterprise';
}

export interface RevenuePoint {
    month: string;
    revenue: number;
    subscribers: number;
}
