"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Lobby, type Setup } from "./Lobby";
import { LiveRoom, type SessionResult } from "./LiveRoom";
import { AnalyzingScreen } from "./AnalyzingScreen";
import { ReportView } from "./ReportView";
import { useCameraMic } from "./useCameraMic";
import { INTERVIEWERS } from "@/lib/interviewers";
import { measureVideo } from "@/lib/browser-video";
import type { HistoryItem, InterviewerId, PreparedQuestion, VideoMetrics, VideoReport } from "@/lib/types";

type Phase = "lobby" | "live" | "analysing" | "report";

const EMPTY_SETUP: Setup = {
  mode: "jd_based",
  presetId: "",
  role: "",
  jobDescription: "",
  registrationNo: "",
  department: "CSE",
  semester: "",
  githubUrl: "",
  linkedinUrl: "",
  resumeFile: null,
};

export function MockInterviewApp() {
  const camera = useCameraMic();
  const { start: startCamera, stop: stopCamera } = camera;

  const [phase, setPhase] = useState<Phase>("lobby");
  const [setup, setSetup] = useState<Setup>(EMPTY_SETUP);
  const [interviewerId, setInterviewerId] = useState<InterviewerId>("meera");
  const [questions, setQuestions] = useState<PreparedQuestion[]>([]);
  const [profileSummary, setProfileSummary] = useState("");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [preparing, setPreparing] = useState(false);
  const [lobbyError, setLobbyError] = useState("");

  const [step, setStep] = useState(0);
  const [stage, setStage] = useState("");
  const [progress, setProgress] = useState(0);
  const [analysisError, setAnalysisError] = useState("");

  const [report, setReport] = useState<VideoReport | null>(null);
  const [reportId, setReportId] = useState<string>("");
  const [emailDelivery, setEmailDelivery] = useState<{ status: string; recipientSummary: string } | null>(null);
  const [metrics, setMetrics] = useState<VideoMetrics | null>(null);
  const [transcript, setTranscript] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [reportRole, setReportRole] = useState("");
  const [createdAt, setCreatedAt] = useState<string | undefined>(undefined);

  const sessionRef = useRef<SessionResult | null>(null);
  const roleRef = useRef("");
  const videoUrlRef = useRef("");

  const refreshHistory = useCallback(async () => {
    try {
      const response = await fetch("/api/video", { cache: "no-store" });
      const data = (await response.json()) as { history?: HistoryItem[]; aiConfigured?: boolean };
      setHistory(data.history ?? []);
      setAiConfigured(Boolean(data.aiConfigured));
    } catch {
      // History is a convenience; the interview works without it.
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const speechApi = (window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ?? (window as Window & { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
      setSpeechSupported(Boolean(speechApi));
      void startCamera();
      void refreshHistory();
    });
    return () => cancelAnimationFrame(frame);
  }, [refreshHistory, startCamera]);

  useEffect(() => {
    if (phase !== "live") return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  useEffect(
    () => () => {
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    },
    [],
  );

  function replaceVideoUrl(next: string) {
    if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    videoUrlRef.current = next;
    setVideoUrl(next);
  }

  async function join() {
    setLobbyError("");
    const role = setup.role.trim();
    if (role.length < 2) {
      setLobbyError("Choose or type the role you are interviewing for.");
      return;
    }
    setPreparing(true);
    try {
      const media = camera.stream ?? (await startCamera());
      if (!media) throw new Error("Camera and microphone access is needed to join. Allow it in your browser's address bar, then try again.");
      const form = new FormData();
      form.set("targetRole", role);
      if (setup.jobDescription.trim()) form.set("jobDescription", setup.jobDescription.trim());
      if (setup.githubUrl.trim()) form.set("githubUrl", setup.githubUrl.trim());
      if (setup.linkedinUrl.trim()) form.set("linkedinUrl", setup.linkedinUrl.trim());
      if (setup.resumeFile) form.set("resumeFile", setup.resumeFile);
      const response = await fetch("/api/video/prepare", { method: "POST", body: form });
      const data = (await response.json()) as { profileSummary?: string; questions?: PreparedQuestion[]; error?: string };
      if (!response.ok || !data.questions?.length) throw new Error(data.error ?? "Could not prepare the interview. Please try again.");
      roleRef.current = role;
      setQuestions(data.questions);
      setProfileSummary(data.profileSummary ?? "");
      setPhase("live");
    } catch (error) {
      setLobbyError(error instanceof Error ? error.message : "Could not join the interview.");
    } finally {
      setPreparing(false);
    }
  }

  async function analyse(session: SessionResult) {
    setAnalysisError("");
    setStep(0);
    setProgress(0);
    setStage("Starting…");
    try {
      const measured = await measureVideo(
        session.file,
        (label, ratio) => {
          setStage(label);
          setProgress(ratio);
          setStep(ratio < 0.78 ? 0 : 1);
        },
        session.durationSeconds,
      );
      setStep(2);
      setStage(aiConfigured ? "Uploading your interview to the AI reviewer" : "Building your signal report");

      const post = (metricsOnly: boolean) => {
        const form = new FormData();
        if (metricsOnly) {
          form.set("metricsOnly", "true");
          form.set("fileName", session.file.name);
          form.set("mimeType", session.file.type || "video/webm");
          form.set("fileBytes", String(session.file.size));
        } else {
          form.set("video", session.file);
        }
        form.set("targetRole", roleRef.current);
        form.set("mode", setup.mode);
        form.set("jobDescription", setup.jobDescription);
        form.set("registrationNo", setup.registrationNo);
        form.set("department", setup.department);
        form.set("semester", setup.semester);
        form.set("transcript", session.transcript);
        form.set("marks", JSON.stringify(session.marks));
        form.set("metrics", JSON.stringify(measured));
        return fetch("/api/video", { method: "POST", body: form });
      };

      let response = await post(false);
      if (response.status === 413) {
        setStage("Recording is large; building the report from local signals");
        response = await post(true);
      }
      const raw = await response.text();
      let data: { id?: string; report?: VideoReport; metrics?: VideoMetrics; emailDelivery?: { status: string; recipientSummary: string }; error?: string } = {};
      try {
        data = JSON.parse(raw) as typeof data;
      } catch {
        throw new Error(`The analysis service returned an unexpected response (HTTP ${response.status}).`);
      }
      if (!response.ok || !data.report) throw new Error(data.error ?? "The interview could not be analysed.");

      setStep(3);
      setReportId(data.id ?? "");
      setEmailDelivery(data.emailDelivery ?? null);
      setReport(data.report);
      setMetrics(data.metrics ?? measured);
      setTranscript(session.transcript);
      setReportRole(roleRef.current);
      setCreatedAt(new Date().toISOString());
      setPhase("report");
      void refreshHistory();
    } catch (error) {
      setAnalysisError(error instanceof Error ? error.message : "The interview could not be analysed.");
    }
  }

  function handleFinish(session: SessionResult) {
    sessionRef.current = session;
    stopCamera();
    replaceVideoUrl(URL.createObjectURL(session.file));
    setReport(null);
    setMetrics(null);
    setPhase("analysing");
    void analyse(session);
  }

  function backToLobby() {
    replaceVideoUrl("");
    setReport(null);
    setMetrics(null);
    setAnalysisError("");
    sessionRef.current = null;
    setPhase("lobby");
    void startCamera();
  }

  function openHistory(item: HistoryItem) {
    replaceVideoUrl("");
    setReportId(item.id);
    setEmailDelivery(null);
    setReport(item.report);
    setMetrics(item.metrics);
    setTranscript(item.transcript);
    setReportRole(item.targetRole);
    setCreatedAt(item.createdAt);
    setPhase("report");
  }

  const patchSetup = (patch: Partial<Setup>) => setSetup((current) => ({ ...current, ...patch }));

  if (phase === "live" && camera.stream && questions.length) {
    return (
      <LiveRoom
        role={setup.role.trim() || reportRole}
        questions={questions}
        interviewer={INTERVIEWERS[interviewerId]}
        stream={camera.stream}
        micLevel={camera.level}
        profileSummary={profileSummary}
        onFinish={handleFinish}
        onLeave={() => setPhase("lobby")}
      />
    );
  }

  if (phase === "analysing") {
    return (
      <AnalyzingScreen
        step={step}
        stage={stage}
        progress={progress}
        error={analysisError}
        onRetry={() => sessionRef.current && void analyse(sessionRef.current)}
        onBack={backToLobby}
      />
    );
  }

  if (phase === "report" && report && metrics) {
    return (
      <ReportView
        reportId={reportId}
        emailDelivery={emailDelivery}
        role={reportRole}
        report={report}
        metrics={metrics}
        transcript={transcript}
        videoUrl={videoUrl}
        createdAt={createdAt}
        onRetake={backToLobby}
        onBack={backToLobby}
      />
    );
  }

  return (
    <Lobby
      stream={camera.stream}
      camError={camera.error}
      camRequesting={camera.requesting}
      micLevel={camera.level}
      dbfs={camera.dbfs}
      onRequestCamera={() => void startCamera()}
      setup={setup}
      onSetup={patchSetup}
      interviewerId={interviewerId}
      onInterviewer={setInterviewerId}
      history={history}
      aiConfigured={aiConfigured}
      speechSupported={speechSupported}
      preparing={preparing}
      error={lobbyError}
      onJoin={() => void join()}
      onOpenHistory={openHistory}
    />
  );
}
