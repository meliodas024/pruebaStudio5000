export interface CorrectedCode {
  issueId: string;
  originalSnippet: string;
  correctedSnippet: string;
  explanation: string;
  applied?: boolean;
  isValid?: boolean;
  warnings?: string[];
}

export interface AnalysisResult {
  id: string;
  type: 'logic' | 'error' | 'optimization' | 'security';
  title: string;
  description: string;
  severity: 'high' | 'medium' | 'low' | 'info';
  snippet?: string;
  routine?: string;
  line?: number;
  suggestedFix?: CorrectedCode;
}

export interface AnalysisSummary {
  totalIssues: number;
  criticalIssues: number;
  warnings: number;
  optimizations: number;
  score: number;
}

export interface MockAnalysisResponse {
  summary: AnalysisSummary & { summary?: string };
  results: AnalysisResult[];
  sessionId?: string;
}

export interface CorrectionSession {
  sessionId: string;
  fileName: string;
  originalFileContent: string;
  originalAnalysis: MockAnalysisResponse;
  appliedCorrections: string[];
  currentFileContent: string;
  geminiSessionId?: string;
  timestamp: number;
}

export interface StudioFile {
  name: string;
  size: number;
  type: string;
  lastModified: number;
  status: 'uploading' | 'parsing' | 'analyzing' | 'completed' | 'error';
  progress: number;
  parsedData?: any;
  analysisResults?: MockAnalysisResponse;
  error?: string;
  correctionSession?: CorrectionSession;
}
