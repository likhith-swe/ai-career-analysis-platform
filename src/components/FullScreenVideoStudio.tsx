"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronRight, Loader2, Maximize2, Minimize2, Mic, MicOff, RotateCcw, Square, Video, Volume2, VolumeX, X } from "lucide-react";
import type { PreparedQuestion } from "@/app/api/video/prepare/route";

type SpeechRecognitionAlternative = { transcript: string };
type SpeechRecognitionResult = { isFinal: boolean; length: number; [index: number]: SpeechRecognitionAlternative };
type SpeechRecognitionEvent = { resultIndex: number; results: { length: number; [index: number]: SpeechRecognitionResult } };
type SpeechRecognitionInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type WindowWithSpeech = Window & {
  SpeechRecognition?: new () => SpeechRecognitionInstance;
  webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
};

const MAX_RECORD_SECONDS = 600;

function formatClock(totalSeconds: number) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

const QUICK_PROMPTS: PreparedQuestion[] = [
  {
    id: "q1",
    topic: "System Architecture",
    question: "Tell me about a system you built end to end and how you measured its impact.",
    rationale: "Default architecture prompt.",
  },
  {
    id: "q2",
    topic: "Debugging & Trade-offs",
    question: "Describe a difficult debugging or latency issue you solved and what trade-offs you made.",
    rationale: "Default debugging prompt.",
  },
  {
    id: "q3",
    topic: "Ambiguity & Delivery",
    question: "Walk me through a project where requirements were unclear and how you delivered it.",
    rationale: "Default delivery prompt.",
  },
];

export function FullScreenVideoStudio({
  targetRole,
  question,
  questions,
  profileSummary,
  onQuestionChange,
  onComplete,
  onClose,
}: {
  targetRole: string;
  question: string;
  questions?: PreparedQuestion[];
  profileSummary?: string;
  onQuestionChange: (next: string) => void;
  onComplete: (recordedFile: File, capturedTranscript: string, recordedDurationSeconds?: number) => void;
  onClose: () => void;
}) {
  const promptItems = (questions?.length ? questions : QUICK_PROMPTS).slice(0, 5);
  const currentQuestionIndex = Math.max(0, promptItems.findIndex((item) => item.question === question));
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsUrlRef = useRef<string>("");
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [micDbfs, setMicDbfs] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [recordedFile, setRecordedFile] = useState<File | null>(null);
  const [recordedUrl, setRecordedUrl] = useState("");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [interimText, setInterimText] = useState("");
  const [speechSupported, setSpeechSupported] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [voiceProvider, setVoiceProvider] = useState("");
  const [timeLimitReached, setTimeLimitReached] = useState(false);

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setMicLevel(0);
    setMicDbfs(null);
  }, []);

  const stopSpeech = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore already-stopped recognition errors.
      }
      recognitionRef.current = null;
    }
    setInterimText("");
  }, []);

  const stopVoice = useCallback(() => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
    if (ttsUrlRef.current) {
      URL.revokeObjectURL(ttsUrlRef.current);
      ttsUrlRef.current = "";
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setAiSpeaking(false);
  }, []);

  const speakWithBrowser = useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setAiSpeaking(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1;
      utterance.pitch = 1;
      utterance.onend = () => setAiSpeaking(false);
      utterance.onerror = () => setAiSpeaking(false);
      setVoiceProvider("Browser Voice");
      setAiSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setAiSpeaking(false);
    }
  }, []);

  const speakQuestion = useCallback(async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    stopVoice();
    setAiSpeaking(true);
    setVoiceProvider("Connecting voice…");
    try {
      const response = await fetch("/api/video/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean }),
      });
      if (!response.ok) {
        speakWithBrowser(clean);
        return;
      }
      const provider = response.headers.get("X-Voice-Provider") === "elevenlabs" ? "ElevenLabs" : "Gemini TTS";
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      ttsUrlRef.current = url;
      const audio = new Audio(url);
      ttsAudioRef.current = audio;
      setVoiceProvider(provider);
      audio.onended = () => {
        setAiSpeaking(false);
        if (ttsUrlRef.current === url) {
          URL.revokeObjectURL(url);
          ttsUrlRef.current = "";
        }
      };
      audio.onerror = () => speakWithBrowser(clean);
      await audio.play();
    } catch {
      speakWithBrowser(clean);
    }
  }, [speakWithBrowser, stopVoice]);

  const stopCamera = useCallback(() => {
    stopMeter();
    stopSpeech();
    stopVoice();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors during teardown.
      }
    }
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
    setRecording(false);
  }, [stopMeter, stopSpeech, stopVoice]);

  const startMeter = useCallback((stream: MediaStream) => {
    stopMeter();
    try {
      const AudioCtx = window.AudioContext;
      if (!AudioCtx || !stream.getAudioTracks().length) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const buffer = new Float32Array(analyser.fftSize);
      const tick = () => {
        analyser.getFloatTimeDomainData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i += 1) sum += buffer[i] * buffer[i];
        const rms = Math.sqrt(sum / buffer.length);
        const db = rms > 0.0001 ? Math.round(20 * Math.log10(rms)) : -80;
        setMicDbfs(db);
        setMicLevel(Math.min(100, Math.max(0, Math.round(((db + 60) / 55) * 100))));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Meter is purely diagnostic; recording still proceeds without it.
    }
  }, [stopMeter]);

  const initCamera = useCallback(async () => {
    setCameraError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 24 } },
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.muted = true;
        await videoRef.current.play().catch(() => undefined);
      }
      startMeter(stream);
      setCameraReady(true);
    } catch (err) {
      setCameraError(err instanceof Error ? `Camera/microphone access failed: ${err.message}` : "Camera/microphone access failed.");
      setCameraReady(false);
    }
  }, [startMeter]);

  const initialQuestionRef = useRef((question || promptItems[0]?.question || "").trim());
  const speakQuestionRef = useRef(speakQuestion);
  speakQuestionRef.current = speakQuestion;
  const initCameraRef = useRef(initCamera);
  initCameraRef.current = initCamera;
  const stopCameraRef = useRef(stopCamera);
  stopCameraRef.current = stopCamera;

  useEffect(() => {
    const speechApi = (window as WindowWithSpeech).SpeechRecognition ?? (window as WindowWithSpeech).webkitSpeechRecognition;
    const frame = requestAnimationFrame(() => {
      setSpeechSupported(Boolean(speechApi));
      void initCameraRef.current();
      if (initialQuestionRef.current) {
        void speakQuestionRef.current(initialQuestionRef.current);
      }
    });
    const onFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.fullscreenElement) onCloseRef.current();
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("keydown", onKeyDown);
      stopCameraRef.current();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);

  const stopRecording = useCallback(() => {
    stopSpeech();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    recorderRef.current = null;
    setRecording(false);
  }, [stopSpeech]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      setSeconds((value) => {
        const next = value + 1;
        if (next >= MAX_RECORD_SECONDS) {
          window.setTimeout(() => {
            setTimeLimitReached(true);
            stopRecording();
          }, 0);
          return MAX_RECORD_SECONDS;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording, stopRecording]);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      }
    } catch {
      // Fixed full-viewport overlay remains active if native fullscreen is blocked.
    }
  }

  function startSpeechCapture() {
    const SpeechCtor = (window as WindowWithSpeech).SpeechRecognition ?? (window as WindowWithSpeech).webkitSpeechRecognition;
    if (!SpeechCtor) return;
    try {
      const recognition = new SpeechCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";
      recognition.onresult = (event) => {
        let finals = "";
        let interims = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const text = event.results[i][0]?.transcript ?? "";
          if (event.results[i].isFinal) finals += `${text} `;
          else interims += text;
        }
        if (finals) setLiveTranscript((prev) => `${prev}${finals}`);
        setInterimText(interims);
      };
      recognition.onerror = () => undefined;
      recognition.start();
      recognitionRef.current = recognition;
    } catch {
      // Optional live captioning.
    }
  }

  function startRecording() {
    if (!streamRef.current) return;
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedFile(null);
    setRecordedUrl("");
    setLiveTranscript("");
    setInterimText("");
    setSeconds(0);
    setTimeLimitReached(false);

    const mimeType =
      ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((type) =>
        MediaRecorder.isTypeSupported(type),
      ) ?? "";
    const recorder = new MediaRecorder(
      streamRef.current,
      mimeType
        ? { mimeType, videoBitsPerSecond: 120_000, audioBitsPerSecond: 32_000 }
        : { videoBitsPerSecond: 120_000, audioBitsPerSecond: 32_000 },
    );
    chunksRef.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "video/webm" });
      const file = new File([blob], `live-studio-${new Date().toISOString().replace(/[:.]/g, "-")}.webm`, {
        type: blob.type || "video/webm",
      });
      setRecordedFile(file);
      setRecordedUrl(URL.createObjectURL(blob));
    };
    recorder.start(1000);
    recorderRef.current = recorder;
    setRecording(true);
    startSpeechCapture();
  }

  function selectQuestion(nextQuestion: string) {
    onQuestionChange(nextQuestion);
    if (voiceEnabled) void speakQuestion(nextQuestion);
  }

  function nextQuestion() {
    if (currentQuestionIndex >= promptItems.length - 1) return;
    const nextItem = promptItems[currentQuestionIndex + 1];
    if (nextItem) selectQuestion(nextItem.question);
  }

  function retake() {
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedFile(null);
    setRecordedUrl("");
    setLiveTranscript("");
    setInterimText("");
    setSeconds(0);
    if (videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.muted = true;
      void videoRef.current.play().catch(() => undefined);
    }
  }

  function submitRecording() {
    if (!recordedFile) return;
    const finalTranscript = `${liveTranscript} ${interimText}`.trim();
    const durationHint = Math.max(1, seconds);
    stopCamera();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    onComplete(recordedFile, finalTranscript, durationHint);
  }

  const fileMb = recordedFile ? recordedFile.size / 1024 / 1024 : 0;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Full-screen live video assessment studio"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 120,
        background: "#121210",
        color: "#f1efe7",
        display: "grid",
        gridTemplateRows: "auto 1fr auto",
        overflow: "hidden",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          padding: "16px 28px",
          borderBottom: "1px solid rgba(241,239,231,.16)",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span className="eyebrow" style={{ color: "#ff4b1f" }}>
            {recording ? "● LIVE RECORDING" : recordedFile ? "● REVIEW RECORDING" : "● STUDIO STANDBY"}
          </span>
          <span style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 12, opacity: 0.85 }}>
            {targetRole || "General interview"}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }} title="Live microphone input level">
            {micDbfs !== null ? <Mic size={14} color="#ff4b1f" /> : <MicOff size={14} opacity={0.5} />}
            <div style={{ width: 88, height: 6, background: "rgba(241,239,231,.18)", overflow: "hidden" }}>
              <div style={{ width: `${micLevel}%`, height: "100%", background: micLevel > 75 ? "#ff4b1f" : "#19764e", transition: "width .08s linear" }} />
            </div>
            <span style={{ fontFamily: "IBM Plex Mono, monospace", fontSize: 11, opacity: 0.75 }}>
              {micDbfs === null ? "--" : `${micDbfs} dBFS`}
            </span>
          </div>

          <span
            style={{
              fontFamily: "IBM Plex Mono, monospace",
              fontSize: 13,
              fontWeight: 700,
              color: MAX_RECORD_SECONDS - seconds <= 60 ? "#ff4b1f" : "#f1efe7",
            }}
            title="10-minute session limit"
          >
            {formatClock(seconds)} / {formatClock(MAX_RECORD_SECONDS)}
          </span>

          <button
            type="button"
            className="btn btn-small"
            style={{ borderColor: "rgba(241,239,231,.35)", color: aiSpeaking ? "#ff4b1f" : "#f1efe7", minHeight: 34 }}
            onClick={() => {
              if (voiceEnabled) {
                setVoiceEnabled(false);
                stopVoice();
              } else {
                setVoiceEnabled(true);
                void speakQuestion(question || promptItems[0]?.question || "");
              }
            }}
          >
            {voiceEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
            {aiSpeaking ? `AI speaking (${voiceProvider})` : voiceEnabled ? "Voice: On" : "Voice: Muted"}
          </button>

          <button
            type="button"
            className="btn btn-small"
            style={{ borderColor: "rgba(241,239,231,.35)", color: "#f1efe7", minHeight: 34 }}
            onClick={() => void toggleFullscreen()}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            {isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          </button>

          <button
            type="button"
            className="btn btn-small"
            style={{ borderColor: "rgba(241,239,231,.35)", color: "#f1efe7", minHeight: 34 }}
            onClick={onClose}
          >
            <X size={13} /> Close
          </button>
        </div>
      </header>

      <div
        style={{
          position: "relative",
          display: "grid",
          gridTemplateColumns: "1fr minmax(300px, 380px)",
          minHeight: 0,
        }}
        className="studio-body"
      >
        <div style={{ position: "relative", background: "#090908", display: "grid", placeItems: "center", minHeight: 0, overflow: "hidden" }}>
          {recordedUrl ? (
            <video src={recordedUrl} controls playsInline style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }}
            />
          )}

          {!cameraReady && !cameraError && !recordedUrl && (
            <div style={{ position: "absolute", display: "flex", alignItems: "center", gap: 10, padding: "12px 18px", background: "rgba(18,18,16,.88)", border: "1px solid rgba(241,239,231,.2)" }}>
              <Loader2 size={16} className="animate-spin" color="#ff4b1f" />
              <span className="micro">Starting camera &amp; microphone…</span>
            </div>
          )}

          {cameraError && !recordedUrl && (
            <div style={{ position: "absolute", maxWidth: 460, padding: 24, border: "1px solid #ff4b1f", background: "rgba(18,18,16,.92)" }}>
              <p className="eyebrow" style={{ color: "#ff4b1f", margin: "0 0 10px" }}>
                Camera / microphone unavailable
              </p>
              <p style={{ margin: "0 0 16px", fontSize: 14, lineHeight: 1.5 }}>{cameraError}</p>
              <button
                type="button"
                className="btn btn-small btn-orange"
                onClick={() => void initCamera()}
              >
                Retry permissions
              </button>
            </div>
          )}

          {!recordedUrl && (
            <div
              style={{
                position: "absolute",
                left: 24,
                right: 24,
                bottom: 24,
                padding: "16px 20px",
                background: "rgba(18,18,16,.78)",
                backdropFilter: "blur(10px)",
                borderLeft: "2px solid #ff4b1f",
              }}
            >
              <span className="micro" style={{ color: "#ff4b1f" }}>
                Interview prompt
              </span>
              <p style={{ margin: "6px 0 0", fontSize: "clamp(16px, 1.5vw, 22px)", lineHeight: 1.35, fontWeight: 600 }}>
                {question || promptItems[0]?.question}
              </p>
            </div>
          )}
        </div>

        <aside
          style={{
            borderLeft: "1px solid rgba(241,239,231,.16)",
            padding: 24,
            display: "flex",
            flexDirection: "column",
            gap: 18,
            overflowY: "auto",
            background: "#161613",
          }}
        >
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span className="micro" style={{ color: "#ff4b1f" }}>
                01 · Question {currentQuestionIndex + 1} of {promptItems.length}
              </span>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-small"
                  style={{ borderColor: "rgba(241,239,231,.25)", color: "#f1efe7", minHeight: 26, padding: "2px 8px" }}
                  onClick={() => void speakQuestion(question || promptItems[0]?.question || "")}
                >
                  <Volume2 size={12} /> Ask aloud
                </button>
                <button
                  type="button"
                  className="btn btn-small"
                  disabled={currentQuestionIndex >= promptItems.length - 1}
                  style={{ borderColor: "rgba(241,239,231,.25)", color: "#f1efe7", minHeight: 26, padding: "2px 8px", opacity: currentQuestionIndex >= promptItems.length - 1 ? 0.45 : 1 }}
                  onClick={nextQuestion}
                >
                  Next <ChevronRight size={12} />
                </button>
              </div>
            </div>
            {profileSummary && (
              <p style={{ margin: "8px 0 0", fontSize: 12, lineHeight: 1.45, color: "rgba(241,239,231,.72)" }}>
                {profileSummary}
              </p>
            )}
            <textarea
              className="textarea"
              style={{
                minHeight: 92,
                marginTop: 8,
                color: "#f1efe7",
                borderColor: "rgba(241,239,231,.25)",
                background: "rgba(255,255,255,.03)",
                fontSize: 14,
              }}
              value={question}
              disabled={recording}
              onChange={(event) => onQuestionChange(event.target.value)}
              placeholder={promptItems[0]?.question}
            />
            {!recordedFile && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                {promptItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    className="btn btn-small"
                    style={{
                      borderColor: question === item.question ? "#ff4b1f" : "rgba(241,239,231,.25)",
                      color: question === item.question ? "#ff4b1f" : "#f1efe7",
                      minHeight: 28,
                      padding: "4px 10px",
                    }}
                    title={item.topic}
                    onClick={() => selectQuestion(item.question)}
                  >
                    Q{idx + 1} · {item.topic}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 150 }}>
            <span className="micro" style={{ color: "rgba(241,239,231,.65)" }}>
              02 · Live transcript draft ({speechSupported ? "optional · editable" : "browser speech unavailable"})
            </span>
            <textarea
              className="textarea"
              style={{
                flex: 1,
                minHeight: 140,
                marginTop: 8,
                color: "#f1efe7",
                borderColor: "rgba(241,239,231,.25)",
                background: "rgba(255,255,255,.03)",
                fontSize: 13,
              }}
              value={recording ? `${liveTranscript}${interimText}` : liveTranscript}
              readOnly={recording}
              onChange={(event) => setLiveTranscript(event.target.value)}
              placeholder={
                speechSupported
                  ? "Spoken words appear here while recording. Leave blank if you prefer Gemini to transcribe directly from audio."
                  : "Optional transcript. Leave blank and Gemini will watch and transcribe your recording directly."
              }
            />
          </div>

          {recordedFile && (
            <div style={{ padding: "12px 14px", border: "1px solid rgba(241,239,231,.2)", fontSize: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Captured clip</span>
                <strong>{fileMb.toFixed(2)} MB</strong>
              </div>
              {fileMb > 4.2 && (
                <p style={{ margin: "8px 0 0", color: "#ff9b7a", lineHeight: 1.45 }}>
                  This clip is close to Vercel&apos;s 4.5 MB upload limit. Keep answers concise (1–2 min) or analyse on localhost.
                </p>
              )}
            </div>
          )}
        </aside>
      </div>

      <footer
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          padding: "16px 28px",
          borderTop: "1px solid rgba(241,239,231,.16)",
          flexWrap: "wrap",
        }}
      >
        <span className="micro" style={{ color: timeLimitReached ? "#ff4b1f" : "rgba(241,239,231,.65)" }}>
          {recording
            ? `10:00 limit active (${formatClock(MAX_RECORD_SECONDS - seconds)} remaining). Click Stop & review when finished.`
            : timeLimitReached
              ? "10-minute limit reached. Recording stopped automatically for review."
              : recordedFile
                ? "Review your recording, then submit for local signal measurement + Gemini video review."
                : "Check your framing and mic meter, then start recording (10:00 max)."}
        </span>

        <div style={{ display: "flex", gap: 10 }}>
          {!recording && !recordedFile && (
            <button
              type="button"
              className="btn btn-orange"
              disabled={!cameraReady}
              onClick={startRecording}
            >
              <Video size={15} /> Start recording
            </button>
          )}
          {recording && (
            <button type="button" className="btn btn-orange" onClick={stopRecording}>
              <Square size={14} /> Stop &amp; review
            </button>
          )}
          {!recording && recordedFile && (
            <>
              <button
                type="button"
                className="btn"
                style={{ borderColor: "rgba(241,239,231,.35)", color: "#f1efe7" }}
                onClick={retake}
              >
                <RotateCcw size={14} /> Re-record
              </button>
              <button type="button" className="btn btn-orange" onClick={submitRecording}>
                <ArrowRight size={14} /> Submit &amp; analyse
              </button>
            </>
          )}
        </div>
      </footer>
      <style>{`@media(max-width:900px){.studio-body{grid-template-columns:1fr!important;grid-template-rows:1fr auto!important}}`}</style>
    </div>
  );
}
