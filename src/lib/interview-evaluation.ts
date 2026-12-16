import { extractSkills } from "./skills";
import type {
  AxisScores,
  InterviewMode,
  InterviewRecommendation,
  MockAnswer,
  MockQuestion,
  MockReport,
  QualificationStatus,
  VideoEvaluationSummary,
  VideoMetrics,
  VideoReport,
} from "./types";

export const EVALUATION_AXES: Array<{ key: keyof AxisScores; label: string; max: number }> = [
  { key: "technicalKnowledge", label: "Technical Knowledge (Programming, Core Subjects, Tools)", max: 30 },
  { key: "problemSolvingCoding", label: "Problem-Solving & Coding Ability", max: 20 },
  { key: "communication", label: "Communication (Fluency, Clarity, Articulation)", max: 15 },
  { key: "jdSkillAlignment", label: "JD Skill Alignment", max: 15 },
  { key: "hrBehavioral", label: "HR & Behavioral Skills", max: 10 },
  { key: "videoQuality", label: "Video Presentation & Quality", max: 10 },
];

function findDimScore(report: VideoReport, patterns: RegExp[]): number | null {
  for (const dim of report.dimensions) {
    if (typeof dim.score === "number" && patterns.some((re) => re.test(dim.name))) {
      return Math.max(0, Math.min(100, dim.score));
    }
  }
  return null;
}

function scale(pct: number, max: number): number {
  return Math.max(0, Math.min(max, Math.round((pct / 100) * max)));
}

function computeVideoQualityPct(metrics: VideoMetrics): number {
  let pts = 0;
  if (metrics.audioAvailable && metrics.averageDbfs !== null) {
    pts += metrics.averageDbfs >= -38 && metrics.averageDbfs <= -6 ? 45 : 25;
  }
  if ((metrics.activeAudioRatio ?? 0) >= 0.3) pts += 25;
  if (metrics.width >= 320 && metrics.sampledFrames > 0) pts += 30;
  return Math.max(20, Math.min(100, pts));
}

export function extractJdRequirementsAndGaps({
  targetRole,
  jobDescription = "",
  transcript = "",
  profileSkills = [],
}: {
  targetRole: string;
  jobDescription?: string;
  transcript?: string;
  profileSkills?: string[];
}): { requiredSkills: string[]; jdSkillGaps: string[] } {
  const jdSource = [jobDescription, targetRole].filter(Boolean).join("\n");
  const requiredSkills = extractSkills(jdSource);
  const candidatePool = new Set<string>([
    ...extractSkills(transcript),
    ...profileSkills,
  ]);
  const jdSkillGaps = requiredSkills.filter((skill) => !candidatePool.has(skill));
  return { requiredSkills, jdSkillGaps };
}

export function evaluateVideoRubric({
  report,
  metrics,
  mode,
  registrationNo = "",
  department = "",
  semester = "",
  targetRole = "",
  jobDescription = "",
  transcript = "",
  profileSkills = [],
}: {
  report: VideoReport;
  metrics: VideoMetrics;
  mode: InterviewMode;
  registrationNo?: string;
  department?: string;
  semester?: string;
  targetRole?: string;
  jobDescription?: string;
  transcript?: string;
  profileSkills?: string[];
}): VideoEvaluationSummary {
  const basePct = report.readiness;
  const videoPct = computeVideoQualityPct(metrics);
  const { requiredSkills, jdSkillGaps } = extractJdRequirementsAndGaps({
    targetRole,
    jobDescription,
    transcript: transcript || report.fullTranscript || report.transcriptExcerpt || "",
    profileSkills,
  });

  if (basePct === null) {
    return {
      mode,
      registrationNo: registrationNo.trim(),
      department: department.trim(),
      semester: semester.trim(),
      requiredSkills,
      jdSkillGaps,
      axisScores: {
        technicalKnowledge: 0,
        problemSolvingCoding: 0,
        communication: 0,
        jdSkillAlignment: 0,
        hrBehavioral: 0,
        videoQuality: scale(videoPct, 10),
      },
      overallScore: null,
      readinessLevel: "Not Measured",
      qualificationStatus: "needs_reassessment",
      recommendation: "Recommended for Reassessment",
      scoreGuideLabel: "Additional Mock Interviews",
    };
  }

  const relPct = findDimScore(report, [/relevan/i, /role/i]) ?? basePct;
  const specPct = findDimScore(report, [/specif/i, /evid/i, /tech/i]) ?? basePct;
  const strPct = findDimScore(report, [/struct/i, /problem/i]) ?? basePct;
  const commPct = findDimScore(report, [/comm/i, /clar/i, /fluen/i]) ?? basePct;

  const axisScores: AxisScores = {
    technicalKnowledge: scale(Math.round((specPct + relPct) / 2), 30),
    problemSolvingCoding: scale(strPct, 20),
    communication: scale(commPct, 15),
    jdSkillAlignment: scale(relPct, 15),
    hrBehavioral: scale(Math.round((strPct + commPct) / 2), 10),
    videoQuality: scale(videoPct, 10),
  };

  const overallScore =
    axisScores.technicalKnowledge +
    axisScores.problemSolvingCoding +
    axisScores.communication +
    axisScores.jdSkillAlignment +
    axisScores.hrBehavioral +
    axisScores.videoQuality;

  const readinessLevel: VideoEvaluationSummary["readinessLevel"] =
    overallScore >= 85
      ? "Highly Ready"
      : overallScore >= 70
        ? "Interview Ready"
        : overallScore >= 50
          ? "Developing"
          : "Beginner";

  const jdOk = mode === "student_based" || axisScores.jdSkillAlignment >= 9;
  const isQualified =
    overallScore >= 70 &&
    axisScores.technicalKnowledge >= 18 &&
    axisScores.communication >= 8 &&
    jdOk;

  const isBelowMin =
    overallScore < 50 || axisScores.technicalKnowledge < 12 || axisScores.communication < 5;

  const qualificationStatus: QualificationStatus = isQualified
    ? "qualified"
    : isBelowMin
      ? "not_qualified"
      : "needs_reassessment";

  const recommendation: InterviewRecommendation = isQualified
    ? "Shortlisted"
    : overallScore >= 50
      ? "Needs Improvement"
      : "Recommended for Reassessment";

  const scoreGuideLabel =
    overallScore >= 85
      ? "Strongly Recommended"
      : overallScore >= 70
        ? "Recommended"
        : overallScore >= 50
          ? "Additional Mock Interviews"
          : "Further Training";

  return {
    mode,
    registrationNo: registrationNo.trim(),
    department: department.trim(),
    semester: semester.trim(),
    requiredSkills,
    jdSkillGaps,
    axisScores,
    overallScore,
    readinessLevel,
    qualificationStatus,
    recommendation,
    scoreGuideLabel,
  };
}

export function evaluateMockSessionSummary({
  targetRole,
  questions,
  answers,
  report,
}: {
  targetRole: string;
  questions: MockQuestion[];
  answers: MockAnswer[];
  report: MockReport;
}): VideoEvaluationSummary {
  const byCategory = (cat: MockQuestion["category"]) => {
    const matching = questions
      .map((q) => ({ q, a: answers.find((entry) => entry.questionId === q.id) }))
      .filter((pair) => pair.q.category === cat);
    if (!matching.length) return report.readiness;
    const total = matching.reduce((sum, pair) => sum + (pair.a?.score ?? 0), 0);
    return Math.round(total / matching.length);
  };

  const techPct = byCategory("technical");
  const rolePct = byCategory("role");
  const behavPct = byCategory("behavioral");
  const sitPct = byCategory("situational");
  const combinedTranscript = answers.map((a) => a.answer).join("\n");
  const { requiredSkills, jdSkillGaps } = extractJdRequirementsAndGaps({
    targetRole,
    transcript: combinedTranscript,
  });

  const axisScores: AxisScores = {
    technicalKnowledge: scale(Math.round((techPct + rolePct) / 2), 30),
    problemSolvingCoding: scale(Math.round((techPct + sitPct) / 2), 20),
    communication: scale(Math.round((behavPct + sitPct) / 2), 15),
    jdSkillAlignment: scale(rolePct, 15),
    hrBehavioral: scale(behavPct, 10),
    videoQuality: 0, // Text mock interview has no video/audio stream.
  };

  const overallScore =
    axisScores.technicalKnowledge +
    axisScores.problemSolvingCoding +
    axisScores.communication +
    axisScores.jdSkillAlignment +
    axisScores.hrBehavioral +
    axisScores.videoQuality;

  const readinessLevel: VideoEvaluationSummary["readinessLevel"] =
    overallScore >= 85
      ? "Highly Ready"
      : overallScore >= 70
        ? "Interview Ready"
        : overallScore >= 50
          ? "Developing"
          : "Beginner";

  const isQualified =
    overallScore >= 70 &&
    axisScores.technicalKnowledge >= 18 &&
    axisScores.communication >= 8;

  const qualificationStatus: QualificationStatus = isQualified
    ? "qualified"
    : overallScore < 50
      ? "not_qualified"
      : "needs_reassessment";

  const recommendation: InterviewRecommendation = isQualified
    ? "Shortlisted"
    : overallScore >= 50
      ? "Needs Improvement"
      : "Recommended for Reassessment";

  const scoreGuideLabel =
    overallScore >= 85
      ? "Strongly Recommended"
      : overallScore >= 70
        ? "Recommended"
        : overallScore >= 50
          ? "Additional Mock Interviews"
          : "Further Training";

  return {
    mode: "jd_based",
    registrationNo: "",
    department: "Alliance University",
    semester: "",
    requiredSkills,
    jdSkillGaps,
    axisScores,
    overallScore,
    readinessLevel,
    qualificationStatus,
    recommendation,
    scoreGuideLabel,
  };
}
