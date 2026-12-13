export type AppLanguage = 'English' | 'Luganda' | 'Kiswahili';
export type AskLanguage = AppLanguage | 'Runyankole' | 'Acholi' | 'Lusoga';

export type UserRole =
  | 'general_user'
  | 'lawyer'
  | 'law_firm'
  | 'legal_aid_org'
  | 'admin'
  | 'community_provider';

export type VerificationStatus =
  | 'Pending verification'
  | 'Under review'
  | 'Verified'
  | 'Rejected'
  | 'Expired or renewal required';

export interface AuthUser {
  id: string;
  username: string;
  fullName?: string;
  email?: string;
  emailVerified?: boolean;
  phone?: string;
  phoneVerified?: boolean;
  district?: string;
  town?: string;
  village?: string;
  preferredLanguage: AppLanguage;
  role: UserRole;
  authProvider: 'google' | 'email' | 'phone';
  createdAt?: string;
}

export interface CaseItem {
  id: string;
  caseNumber: string;
  userId?: string | null;
  lat: string;
  lng: string;
  place: string;
  disputeType: string;
  description: string;
  phone: string;
  councilLevel: string;
  status: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
  fileName?: string;
  citations?: Array<{ title: string; section: string; pdfUrl?: string; officialUrl?: string }>;
  mapLinks?: Array<{ title: string; uri: string; snippets?: string[] }>;
  crisisAlert?: boolean;
  recommendedProviders?: ProviderRecommendation[];
}

export interface SavedConversation {
  id: string;
  title: string;
  language: string;
  messages: ChatMessage[];
  updatedAt: string;
}

export interface SavedGuidanceItem {
  id: string;
  title: string;
  topicKey: string;
  summary: string;
  language: string;
  createdAt: string;
}

export type LegalSpecialty =
  | 'Criminal law'
  | 'Family law'
  | 'Land and property law'
  | 'Human rights'
  | "Children's rights"
  | 'Employment law'
  | 'Civil litigation'
  | 'Domestic violence'
  | 'Constitutional law'
  | 'Immigration law';

export interface ProviderRecommendation {
  id: string;
  name: string;
  providerType: 'lawyer' | 'law_firm' | 'legal_aid_org';
  district: string;
  town: string;
  specialties: LegalSpecialty[];
  offersLegalAid: boolean;
  phone: string;
  email: string;
  website?: string;
  parentProviderName?: string;
  contactPerson?: string;
  referralNotes?: string;
  canReceivePlatformReferrals: boolean;
  verificationStatus: VerificationStatus;
}

export interface LegalProvider {
  id: string;
  ownerUserId?: string;
  /** Parent law firm or legal-aid organisation when this is a lawyer profile managed by that institution. */
  parentProviderId?: string;
  parentProviderName?: string;
  contactPerson?: string;
  canReceivePlatformReferrals?: boolean;
  /** Demo records are fictional and must never accept referrals or be shown as real contacts. */
  isDemo?: boolean;
  /** Publicly confirmed districts served by this provider, where known. */
  serviceDistricts?: string[];
  /** Important limits or instructions to disclose before referring a user. */
  referralNotes?: string;
  name: string;
  providerType: 'lawyer' | 'law_firm' | 'legal_aid_org';
  district: string;
  town: string;
  locationDetails: string;
  specialties: LegalSpecialty[];
  offersLegalAid: boolean;
  proBonoNotes: string;
  languages: string[];
  phone: string;
  email: string;
  website?: string;
  officeHours: string;
  bio: string;
  ulsRollNumber?: string;
  verificationStatus: VerificationStatus;
  verificationSourceNote: string;
  lastVerifiedAt?: string;
  hasPrivateCertificate?: boolean;
  certificateOriginalName?: string;
  certificateUploadedAt?: string;
  certificateExpiryDate?: string;
}

export interface ReferralRequest {
  id: string;
  userId: string;
  providerId: string;
  providerName: string;
  specialty: string;
  district: string;
  summary: string;
  contactPhone: string;
  status: 'Submitted' | 'Acknowledged' | 'Consultation Scheduled' | 'Completed' | 'Declined';
  instructions: string;
  createdAt: string;
  updatedAt: string;
}

export interface FamilyAssessmentInput {
  dependentChildren: number;
  childrenAgeRanges: string;
  householdIncomeSituation: string;
  primaryEarnerUnavailable: boolean;
  lostPrimaryIncome: boolean;
  immediateFoodNeeds: boolean;
  housingInsecurity: boolean;
  schoolFeesNeeds: boolean;
  medicalNeeds: boolean;
  disabilitySupportNeeds: boolean;
  urgentSafetyConcerns: boolean;
  hasCommunitySupport: boolean;
  district: string;
  town: string;
  situationContext: string;
  optionalNotes: string;
}

export interface SupportPathway {
  category: 'Child welfare' | 'Family and community assistance' | 'Economic support' | 'Legal support';
  title: string;
  organization: string;
  whyMatched: string;
  actionSteps: string[];
  contact: string;
  verificationLabel: 'Verified Public Institution' | 'Verified Legal Aid Organization' | 'Statutory District Service';
  sourceNote: string;
}

export interface FamilyAssessmentRecord extends FamilyAssessmentInput {
  id: string;
  userId: string;
  pathways: SupportPathway[];
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  body: string;
  read: boolean;
  linkPath?: string;
  createdAt: string;
}

export interface PublicInstitution {
  id: string;
  name: string;
  category: 'police_station' | 'lc_office' | 'court' | 'legal_aid' | 'community_office';
  district: string;
  town: string;
  address: string;
  lat: number;
  lng: number;
  phone?: string;
  hours?: string;
  verificationLabel: 'Verified Public Institution' | 'Verified Legal Aid Organization';
  notes: string;
}

export interface LegalResourceTopic {
  id: string;
  slug: string;
  title: string;
  shortTitle: string;
  actCitation: string;
  lastVerified: string;
  amendmentStatus: string;
  pdfPath?: string;
  officialUrl: string;
  summary: string;
  keyProvisions: Array<{ section: string; plainEnglish: string; detail: string }>;
  practicalNextSteps: string[];
  documentsToPrepare: string[];
  urgentWarnings: string[];
}

export interface ErrorReportItem {
  id: string;
  userId: string;
  targetType: string;
  targetId?: string;
  description: string;
  status: 'Open' | 'Reviewing' | 'Resolved';
  adminNotes?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    L?: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    SpeechRecognition?: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    webkitSpeechRecognition?: any;
    gm_authFailure?: () => void;
  }
}
