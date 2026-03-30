// Enums
export enum SubscriptionTier {
  TRIAL = 'TRIAL',
  PRO = 'PRO',
  ENTERPRISE = 'ENTERPRISE',
}

export enum UserRole {
  ADMIN = 'ADMIN',
  SUPERVISOR = 'SUPERVISOR',
  CLINICIAN = 'CLINICIAN',
  VIEWER = 'VIEWER',
}

export enum AgeRange {
  AGE_0_5 = 'AGE_0_5',
  AGE_6_12 = 'AGE_6_12',
  AGE_13_17 = 'AGE_13_17',
  AGE_18_25 = 'AGE_18_25',
  AGE_26_PLUS = 'AGE_26_PLUS',
}

export enum ClientSetting {
  CLINIC = 'CLINIC',
  SCHOOL = 'SCHOOL',
  HOME = 'HOME',
  COMMUNITY = 'COMMUNITY',
}

export enum BehaviorFunction {
  ATTENTION = 'ATTENTION',
  ESCAPE = 'ESCAPE',
  TANGIBLE = 'TANGIBLE',
  SENSORY = 'SENSORY',
  UNKNOWN = 'UNKNOWN',
}

export enum MeasurementType {
  FREQUENCY = 'FREQUENCY',
  DURATION = 'DURATION',
  LATENCY = 'LATENCY',
  INTERVAL = 'INTERVAL',
}

export enum BehaviorStatus {
  ACTIVE = 'ACTIVE',
  MASTERED = 'MASTERED',
  DISCONTINUED = 'DISCONTINUED',
}

export enum DocumentType {
  ASSESSMENT = 'ASSESSMENT',
  TREATMENT_PLAN = 'TREATMENT_PLAN',
  PROGRESS_NOTE = 'PROGRESS_NOTE',
  INTAKE = 'INTAKE',
  OTHER = 'OTHER',
}

export enum PiiScanStatus {
  PENDING = 'PENDING',
  PASSED = 'PASSED',
  FLAGGED = 'FLAGGED',
}

export enum AIModule {
  CONSULTATION = 'CONSULTATION',
  INTERVENTION_GENERATION = 'INTERVENTION_GENERATION',
  PLAN_REVIEW = 'PLAN_REVIEW',
}

// API types
export interface ApiError {
  statusCode: number;
  message: string;
  code: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface JwtPayload {
  userId: string;
  accountId: string;
  role: UserRole;
  email: string;
}

// Request/Response types
export interface RegisterRequest {
  email: string;
  password: string;
  displayName: string;
  accountName: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface CreateClientRequest {
  alias: string;
  ageRange: AgeRange;
  diagnosisCodes: string[];
  setting: ClientSetting;
}

export interface CreateBehaviorRequest {
  label: string;
  operationalDefinition: string;
  topography: string[];
  functionHypothesis: BehaviorFunction;
  baselineFrequency?: string;
  measurementType: MeasurementType;
}

// DTO types (safe for frontend)
export interface AccountDto {
  id: string;
  name: string;
  baaSignedAt: string | null;
  dataRegion: string;
  subscriptionTier: SubscriptionTier;
  createdAt: string;
}

export interface UserDto {
  id: string;
  accountId: string;
  email: string;
  displayName: string;
  role: UserRole;
  mfaEnabled: boolean;
  createdAt: string;
}

export interface ClientDto {
  id: string;
  accountId: string;
  alias: string;
  ageRange: AgeRange;
  diagnosisCodes: string[];
  setting: ClientSetting;
  active: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface BehaviorDto {
  id: string;
  clientId: string;
  accountId: string;
  label: string;
  operationalDefinition: string;
  topography: string[];
  functionHypothesis: BehaviorFunction;
  baselineFrequency: string | null;
  measurementType: MeasurementType;
  status: BehaviorStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDto {
  id: string;
  clientId: string;
  accountId: string;
  documentType: DocumentType;
  title: string;
  storageKey: string;
  vectorNamespace: string;
  chunkCount: number;
  piiScanStatus: PiiScanStatus;
  uploadedBy: string;
  uploadedAt: string;
}
