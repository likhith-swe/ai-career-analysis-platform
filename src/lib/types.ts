export type ResourceLink = {
  label: string;
  url: string;
  kind: "unstop" | "docs" | "practice" | "course";
};

export type CriterionStatus = "pass" | "warn" | "fail";

export type CriterionResult = {
  id: string;
  name: string;
  max: number;
  score: number;
  status: CriterionStatus;
  summary: string;
  evidence: string[];
  fix: string;
};

export type Improvement = {
  id: string;
  priority: number;
  title: string;
  detail: string;
  before?: string;
  after?: string;
  possibleGain: number;
  links: ResourceLink[];
};

export type ScanReport = {
  score: number;
  criteria: CriterionResult[];
  stats: {
    words: number;
    bullets: number;
    lines: number;
    quantifiedBullets: number;
    strongVerbBullets: number;
    detectedSections: string[];
  };
  matchedSkills: string[];
  jobSkills: string[];
  missingSkills: string[];
  improvements: Improvement[];
  contact: { email: boolean; phone: boolean; linkedin: boolean; city: boolean };
  engine: string;
  gradedAt: string;
};

export type MarketRole = {
  id: string;
  title: string;
  company: string;
  kind: string;
  url: string;
  location: string;
  description: string;
  skills: string[];
  canonicalSkills: string[];
  salary: string | null;
  salaryAnnualMin?: number | null;
  salaryAnnualMax?: number | null;
  deadline: string | null;
  updatedAt: string | null;
  fetchedAt: string;
  source: "Unstop";
  fit?: number;
  covered?: string[];
  gaps?: string[];
};

export type VideoMetrics = {
  durationSeconds: number;
  width: number;
  height: number;
  fileBytes: number;
  audioAvailable: boolean;
  averageDbfs: number | null;
  activeAudioRatio: number | null;
  pauseCount: number | null;
  longestPauseSeconds: number | null;
  averageLuminance: number | null;
  luminanceVariation: number | null;
  visualChangeRatio: number | null;
  sampledFrames: number;
  transcriptWords: number | null;
  wordsPerMinute: number | null;
  fillerPerHundredWords: number | null;
};

export type VideoDimension = {
  name: string;
  score: number | null;
  finding: string;
  evidence: string;
};

export type QuestionReview = {
  question: string;
  score: number | null;
  feedback: string;
  improvement: string;
};

export type InterviewMode = "jd_based" | "student_based";
export type QualificationStatus = "qualified" | "not_qualified" | "needs_reassessment";
export type InterviewRecommendation = "Shortlisted" | "Needs Improvement" | "Recommended for Reassessment";

export type AxisScores = {
  technicalKnowledge: number;
  problemSolvingCoding: number;
  communication: number;
  jdSkillAlignment: number;
  hrBehavioral: number;
  videoQuality: number;
};

export type VideoEvaluationSummary = {
  mode: InterviewMode;
  registrationNo: string;
  department: string;
  semester: string;
  requiredSkills?: string[];
  jdSkillGaps?: string[];
  evaluatorRemarks?: string;
  evaluatorName?: string;
  evaluatedAt?: string;
  axisScores: AxisScores;
  overallScore: number | null;
  readinessLevel: "Beginner" | "Developing" | "Interview Ready" | "Highly Ready" | "Not Measured";
  qualificationStatus: QualificationStatus;
  recommendation: InterviewRecommendation;
  scoreGuideLabel: string;
};

export type VideoReport = {
  readiness: number | null;
  verdict: string;
  provider: "local-signals" | "gemini";
  summary: string;
  dimensions: VideoDimension[];
  strengths: string[];
  flaws: string[];
  actions: string[];
  timestamps?: { time: string; observation: string }[];
  transcriptExcerpt?: string;
  fullTranscript?: string;
  questionReviews?: QuestionReview[];
  evaluation?: VideoEvaluationSummary;
  limitations: string[];
  resources: ResourceLink[];
};

export type PreparedQuestion = {
  id: string;
  topic: string;
  question: string;
  rationale: string;
};

export type QuestionMark = { index: number; question: string; startSeconds: number };

export type InterviewerId = "meera" | "arjun";

export type HistoryItem = {
  id: string;
  targetRole: string;
  question: string;
  fileName: string;
  metrics: VideoMetrics;
  report: VideoReport;
  transcript: string;
  createdAt: string;
};

export type MockQuestion = {
  id: string;
  prompt: string;
  category: "behavioral" | "technical" | "role" | "situational";
  difficulty: "foundation" | "intermediate" | "advanced";
  probes: string[];
  keywords: string[];
};

export type MockAnswer = {
  questionId: string;
  answer: string;
  seconds: number;
  score: number | null;
  feedback: string[];
  metrics?: {
    words: number;
    numbers: number;
    starParts: number;
    keywordCoverage: number;
    fillerCount: number;
  };
};

export type MockReport = {
  readiness: number;
  verdict: string;
  summary: string;
  strengths: string[];
  priorities: string[];
  resources: ResourceLink[];
};
