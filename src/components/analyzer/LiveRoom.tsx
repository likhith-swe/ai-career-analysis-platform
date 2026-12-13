"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Captions, Check, Flag, Mic, MicOff, PhoneOff, RotateCcw, Video, VideoOff, Volume2, VolumeX } from "lucide-react";
import { Shell } from "./Shell";
import { SelfView } from "./SelfView";
import { formatClock } from "@/lib/readiness";
import type { Interviewer } from "@/lib/interviewers";
import type { PreparedQuestion, QuestionMark } from "@/lib/types";

const MAX_RECORD_SECONDS = 600;

type SpeechAlt = { transcript: string };
type SpeechResult = { isFinal: boolean; length: number; [index: number]: SpeechAlt };
type SpeechEvent = { resultIndex: number; results: { length: number; [index: number]: SpeechResult } };
type SpeechInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechCtor = new () => SpeechInstance;
type WindowWithSpeech = Window & { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };

export type SessionResult = {
  file: File;
  transcript: string;
  durationSeconds: number;
  marks: QuestionMark[];
};

const TRANSITIONS = ["Thank you for that.", "Great, thanks.", "Understood. Let's move on.", "I appreciate the detail."];

function pickBrowserVoice(hint: "female" | "male") {
  const voices = window.speechSynthesis.getVoices().filter((voice) => /^en/i.test(voice.lang));
  const female = /female|samantha|zira|susan|karen|aria|jenny|victoria|moira|tessa|veena/i;
  const male = /(?<!fe)male|daniel|david|guy|alex|mark|fred|rishi|oliver/i;
  const pattern = hint === "female" ? female : male;
  return voices.find((voice) => pattern.test(voice.name)) ?? voices.find((voice) => /^en-(IN|GB|US)/i.test(voice.lang)) ?? voices[0];
}

export function LiveRoom({
  role,
  questions,
  interviewer,
  stream,
  micLevel,
  profileSummary,
  onFinish,
  onLeave,
}: {
  role: string;
  questions: PreparedQuestion[];
  interviewer: Interviewer;
  stream: MediaStream;
  micLevel: number;
  profileSummary: string;
  onFinish: (result: SessionResult) => void;
  onLeave: () => void;
}) {
  const total = questions.length;
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"starting" | "asking" | "answering" | "finishing">("starting");
  const [seconds, setSeconds] = useState(0);
  const [caption, setCaption] = useState("");
  const [liveFinal, setLiveFinal] = useState("");
  const [interim, setInterim] = useState("");
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [voiceOn, setVoiceOn] = useState(true);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [limitHit, setLimitHit] = useState(false);

  const indexRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const flowRef = useRef(0);
  const speakIdRef = useRef(0);
  const settleRef = useRef<(() => void) | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef("");
  const recognitionRef = useRef<SpeechInstance | null>(null);
  const listeningRef = useRef(false);
  const finalRef = useRef("");
  const interimRef = useRef("");
  const answersRef = useRef<string[]>([]);
  const marksRef = useRef<QuestionMark[]>([]);
  const voiceOnRef = useRef(true);
  const finishedRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  const elapsed = () => Math.max(0, (Date.now() - startedAtRef.current) / 1000);

  /* ── interviewer voice ─────────────────────────────────────────────── */
  const stopVoice = useCallback(() => {
    speakIdRef.current += 1;
    audioRef.current?.pause();
    audioRef.current = null;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = "";
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    const settle = settleRef.current;
    settleRef.current = null;
    settle?.();
  }, []);

  const [speaking, setSpeaking] = useState(false);

  const speak = useCallback(
    (text: string) => {
      stopVoice();
      const id = speakIdRef.current;
      setCaption(text);
      if (!voiceOnRef.current) return Promise.resolve();
      setSpeaking(true);
      return new Promise<void>((resolve) => {
        let settled = false;
        let safety = window.setTimeout(() => finish(), 60_000);
        function finish() {
          if (settled) return;
          settled = true;
          window.clearTimeout(safety);
          if (settleRef.current === finish) settleRef.current = null;
          setSpeaking(false);
          resolve();
        }
        settleRef.current = finish;
        const browserSpeak = () => {
          if (settled || speakIdRef.current !== id) return finish();
          if (!("speechSynthesis" in window)) return finish();
          // Some browsers never fire `onend`; never leave the student waiting on a silent interviewer.
          window.clearTimeout(safety);
          safety = window.setTimeout(() => finish(), text.length * 90 + 3000);
          try {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(text);
            const voice = pickBrowserVoice(interviewer.voiceHint);
            if (voice) utterance.voice = voice;
            utterance.rate = 1;
            utterance.onend = finish;
            utterance.onerror = finish;
            window.speechSynthesis.speak(utterance);
          } catch {
            finish();
          }
        };
        fetch("/api/video/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, voice: interviewer.id }),
        })
          .then(async (response) => {
            if (speakIdRef.current !== id) return finish();
            if (!response.ok) return browserSpeak();
            const blob = await response.blob();
            if (speakIdRef.current !== id) return finish();
            const url = URL.createObjectURL(blob);
            urlRef.current = url;
            const audio = new Audio(url);
            audioRef.current = audio;
            audio.onended = finish;
            audio.onerror = browserSpeak;
            await audio.play();
          })
          .catch(browserSpeak);
      });
    },
    [interviewer.id, interviewer.voiceHint, stopVoice],
  );

  /* ── live captions of the student's own words ──────────────────────── */
  const stopListening = useCallback(() => {
    listeningRef.current = false;
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onend = null;
      try {
        recognition.stop();
      } catch {
        // Already stopped.
      }
    }
    setInterim("");
  }, []);

  const startListening = useCallback(() => {
    const Ctor = (window as WindowWithSpeech).SpeechRecognition ?? (window as WindowWithSpeech).webkitSpeechRecognition;
    if (!Ctor) return;
    listeningRef.current = true;
    const begin = () => {
      if (!listeningRef.current) return;
      try {
        const recognition = new Ctor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = "en-US";
        recognition.onresult = (event) => {
          let finals = "";
          let interims = "";
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const text = event.results[i][0]?.transcript ?? "";
            if (event.results[i].isFinal) finals += `${text.trim()} `;
            else interims += text;
          }
          if (finals) {
            finalRef.current += finals;
            setLiveFinal(finalRef.current);
          }
          interimRef.current = interims;
          setInterim(interims);
        };
        recognition.onerror = () => undefined;
        recognition.onend = () => {
          if (listeningRef.current) window.setTimeout(begin, 250);
        };
        recognition.start();
        recognitionRef.current = recognition;
      } catch {
        // Live transcript is optional; the recording is analysed either way.
      }
    };
    begin();
  }, []);

  const commitAnswer = useCallback(() => {
    stopListening();
    const text = `${finalRef.current} ${interimRef.current}`.replace(/\s+/g, " ").trim();
    answersRef.current[indexRef.current] = text;
    finalRef.current = "";
    interimRef.current = "";
    setLiveFinal("");
    setInterim("");
  }, [stopListening]);

  /* ── interview flow ─────────────────────────────────────────────────── */
  const ask = useCallback(
    async (i: number, mode: "first" | "next" | "repeat") => {
      const flow = (flowRef.current += 1);
      stopListening();
      setPhase("asking");
      const question = questions[i].question;
      let line = question;
      if (mode === "first") line = `Hi, I'm ${interviewer.name}. Thanks for joining, and relax, this is just a conversation. Let's begin. ${question}`;
      if (mode === "next") line = `${i === total - 1 ? "Alright, one last question." : TRANSITIONS[(i - 1) % TRANSITIONS.length]} ${question}`;
      if (mode !== "repeat") marksRef.current.push({ index: i, question, startSeconds: Math.round(elapsed()) });
      await speak(line);
      if (flow !== flowRef.current || finishedRef.current) return;
      setPhase("answering");
      startListening();
    },
    [interviewer.name, questions, speak, startListening, stopListening, total],
  );

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    flowRef.current += 1;
    commitAnswer();
    stopVoice();
    setPhase("finishing");
    const duration = Math.max(1, Math.round(elapsed()));
    const transcript = answersRef.current.filter(Boolean).join("\n\n");
    const marks = marksRef.current;
    const recorder = recorderRef.current;
    const build = () => {
      const type = recorder?.mimeType || "video/webm";
      const blob = new Blob(chunksRef.current, { type });
      const file = new File([blob], `mock-interview-${new Date().toISOString().replace(/[:.]/g, "-")}.webm`, { type });
      onFinishRef.current({ file, transcript, durationSeconds: duration, marks });
    };
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = build;
      recorder.stop();
    } else {
      build();
    }
  }, [commitAnswer, stopVoice]);

  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  function nextQuestion() {
    if (phase !== "answering") return;
    commitAnswer();
    if (index >= total - 1) {
      finish();
      return;
    }
    const next = index + 1;
    indexRef.current = next;
    setIndex(next);
    void ask(next, "next");
  }

  function endEarly() {
    if (phase === "finishing") return;
    finish();
  }

  function leave() {
    if (!window.confirm("Leave the interview? This recording will be discarded and nothing will be analysed.")) return;
    finishedRef.current = true;
    flowRef.current += 1;
    stopListening();
    stopVoice();
    const recorder = recorderRef.current;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      if (recorder.state !== "inactive") recorder.stop();
    }
    onLeave();
  }

  /* ── mount: start recording + first question ────────────────────────── */
  useEffect(() => {
    const SpeechApi = (window as WindowWithSpeech).SpeechRecognition ?? (window as WindowWithSpeech).webkitSpeechRecognition;
    const kickoff = window.setTimeout(() => {
      setSpeechSupported(Boolean(SpeechApi));
      const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
      const bitrate = { videoBitsPerSecond: 120_000, audioBitsPerSecond: 32_000 };
      try {
        const recorder = new MediaRecorder(stream, mimeType ? { mimeType, ...bitrate } : bitrate);
        chunksRef.current = [];
        recorder.ondataavailable = (event) => {
          if (event.data.size) chunksRef.current.push(event.data);
        };
        recorder.start(1000);
        recorderRef.current = recorder;
      } catch {
        // Surfaced as an analysis error if no media could be recorded.
      }
      startedAtRef.current = Date.now();
      void ask(0, "first");
    }, 350);

    const timer = window.setInterval(() => {
      if (!startedAtRef.current || finishedRef.current) return;
      const value = Math.floor(elapsed());
      setSeconds(value);
      if (value >= MAX_RECORD_SECONDS) {
        setLimitHit(true);
        finishRef.current();
      }
    }, 500);

    return () => {
      window.clearTimeout(kickoff);
      window.clearInterval(timer);
      flowRef.current += 1;
      listeningRef.current = false;
      const recognition = recognitionRef.current;
      if (recognition) {
        recognition.onend = null;
        try {
          recognition.stop();
        } catch {
          // Already stopped.
        }
      }
      stopVoice();
      const recorder = recorderRef.current;
      if (recorder && !finishedRef.current) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        if (recorder.state !== "inactive") recorder.stop();
      }
      stream.getTracks().forEach((track) => {
        track.enabled = true;
      });
    };
    // Runs once per mount: the room owns the interview timeline.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleMic() {
    const next = !micOn;
    setMicOn(next);
    stream.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
  }
  function toggleCam() {
    const next = !camOn;
    setCamOn(next);
    stream.getVideoTracks().forEach((track) => {
      track.enabled = next;
    });
  }
  function toggleVoice() {
    const next = !voiceOn;
    setVoiceOn(next);
    voiceOnRef.current = next;
    if (!next) stopVoice();
  }
  function repeat() {
    if (phase === "finishing" || phase === "starting") return;
    // Repeating keeps whatever was already said for this answer.
    void ask(index, "repeat");
  }

  const current = questions[index];
  const isLast = index >= total - 1;
  const talking = micOn && micLevel > 22 && phase === "answering";
  const statusLabel = phase === "asking" ? "Speaking" : phase === "answering" ? "Listening" : phase === "finishing" ? "Wrapping up" : "Connecting";
  const wordCount = `${liveFinal} ${interim}`.trim().split(/\s+/).filter(Boolean).length;
  const remaining = MAX_RECORD_SECONDS - seconds;

  return (
    <Shell
      fit
      tone="rec"
      railText={`Live · ${interviewer.name} · Q${index + 1}/${total}`}
      right={
        <>
          <span className="chip truncate hide-sm" title={role}>
            {role}
          </span>
          <span className="chip rec">
            <span className="live-dot" /> REC {formatClock(seconds)}
          </span>
        </>
      }
    >
      <div className="live">
        {/* ───── main stage: the interviewer ───── */}
        <div className="stage-wrap">
          <div className={`tile ${phase === "asking" ? "speaking" : phase === "answering" ? "listening" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="iv-photo" src={interviewer.photo} alt={`${interviewer.name}, your interviewer`} />
            <i className="corner tl" />
            <i className="corner tr" />
            <i className="corner bl" />
            <i className="corner br" />

            <div className="name-tag">
              <b>{interviewer.name}</b>
              <span className="micro" style={{ margin: 0 }}>
                {interviewer.title}
              </span>
            </div>
            <div className="status-tag" aria-live="polite">
              <span className={`wave ${phase === "answering" ? "listen" : phase === "asking" && speaking ? "" : "idle"}`} aria-hidden="true">
                {[0, 1, 2, 3, 4].map((n) => (
                  <span key={n} style={{ ["--i" as string]: n }} />
                ))}
              </span>
              <span className="micro" style={{ margin: 0, color: phase === "answering" ? "var(--green)" : phase === "asking" ? "var(--orange)" : undefined }}>
                {statusLabel}
              </span>
            </div>

            {captionsOn && phase === "asking" && caption && (
              <div className="caption" role="status">
                <span className="micro">{interviewer.name.split(" ")[0]} is asking</span>
                {caption}
              </div>
            )}
            {phase === "answering" && (
              <div className="caption" style={{ borderLeftColor: "var(--green)" }}>
                <span className="micro" style={{ color: "var(--green)" }}>
                  Your turn · take your time
                </span>
                <span style={{ fontSize: "0.82em", fontWeight: 500, color: "#4d4c46" }}>
                  Answer out loud as you would in a real interview, then press <b>{isLast ? "Finish interview" : "Next question"}</b>.
                </span>
              </div>
            )}

            {/* ───── your own tile, picture-in-picture ───── */}
            <div className={`pip ${talking ? "talking" : ""}`}>
              {camOn ? (
                <SelfView stream={stream} />
              ) : (
                <div className="pip-off">
                  <VideoOff size={22} color="#6f6e66" />
                </div>
              )}
              <span className="pip-label">
                {micOn ? <Mic size={11} /> : <MicOff size={11} color="#b23a3a" />} You
              </span>
            </div>
          </div>
        </div>

        {/* ───── side panel: question, progress, live transcript ───── */}
        <aside className="side" aria-label="Interview progress">
          <div className="side-sec">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <span className="micro orange" style={{ margin: 0 }}>
                Question {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
              </span>
              <span className="tag" style={{ margin: 0 }}>
                {current.topic}
              </span>
            </div>
            <p className="q-text">{current.question}</p>
            {profileSummary && index === 0 && (
              <p className="micro" style={{ marginTop: 12, textTransform: "none", letterSpacing: ".02em", fontSize: 11 }}>
                {profileSummary}
              </p>
            )}
          </div>

          <div className="side-sec">
            <span className="sec-label" style={{ marginBottom: 6 }}>
              Interview agenda
            </span>
            <div className="steps">
              {questions.map((item, i) => (
                <div key={item.id} className={`step ${i < index ? "done" : i === index ? "now" : "todo"}`}>
                  <span className="num">{i < index ? <Check size={12} /> : i + 1}</span>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.topic}</span>
                  <span className="micro" style={{ margin: 0 }}>
                    {i < index ? "Done" : i === index ? "Now" : ""}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="side-sec" style={{ flex: 1, display: "flex", flexDirection: "column", borderBottom: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <span className="sec-label" style={{ margin: 0 }}>
                Your words · live
              </span>
              <span className="micro" style={{ margin: 0 }}>
                {wordCount} words
              </span>
            </div>
            <div className="transcript-box">
              {liveFinal || interim ? (
                <>
                  {liveFinal}
                  <span className="interim">{interim}</span>
                </>
              ) : (
                <span style={{ color: "var(--muted)" }}>
                  {speechSupported
                    ? phase === "answering"
                      ? "Listening… start speaking and your words appear here."
                      : "Your answer will be transcribed here once the question is asked."
                    : "Live transcript isn't available in this browser (use Chrome or Edge). Don't worry — your video and audio are still recorded and the AI listens to every word."}
                </span>
              )}
            </div>
            <p className="micro" style={{ marginTop: 12, textTransform: "none", letterSpacing: ".02em", fontSize: 11.5, lineHeight: 1.5 }}>
              <b style={{ color: "var(--ink)" }}>Tip:</b> structure answers as Situation → Task → Action → Result, and include one number.
            </p>
          </div>
        </aside>

        {/* ───── Meet-style control bar ───── */}
        <div className="controls">
          <div className="controls-left">
            <span className="micro" style={{ margin: 0, color: remaining <= 60 ? "var(--orange)" : undefined }}>
              {formatClock(seconds)} / {formatClock(MAX_RECORD_SECONDS)} {limitHit ? "· limit reached" : ""}
            </span>
            <span style={{ fontSize: 13, fontWeight: 650, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Mock interview · {role}</span>
          </div>

          <div className="controls-mid">
            <button type="button" className={`ctrl ${micOn ? "" : "off"}`} onClick={toggleMic} aria-label={micOn ? "Mute microphone" : "Unmute microphone"} title={micOn ? "Mute microphone" : "Unmute microphone"}>
              {micOn ? <Mic size={18} /> : <MicOff size={18} />}
              {micOn && (
                <span className="lvl">
                  <span style={{ width: `${micLevel}%` }} />
                </span>
              )}
            </button>
            <button type="button" className={`ctrl ${camOn ? "" : "off"}`} onClick={toggleCam} aria-label={camOn ? "Turn camera off" : "Turn camera on"} title={camOn ? "Turn camera off" : "Turn camera on"}>
              {camOn ? <Video size={18} /> : <VideoOff size={18} />}
            </button>
            <button type="button" className={`ctrl ${captionsOn ? "on" : ""}`} onClick={() => setCaptionsOn((value) => !value)} aria-label="Toggle captions" title="Captions">
              <Captions size={18} />
            </button>
            <button type="button" className={`ctrl ${voiceOn ? "" : "off"}`} onClick={toggleVoice} aria-label={voiceOn ? "Mute interviewer voice" : "Unmute interviewer voice"} title={voiceOn ? "Mute interviewer voice" : "Unmute interviewer voice"}>
              {voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
            <button type="button" className="ctrl" onClick={repeat} disabled={phase === "starting" || phase === "finishing"} aria-label="Ask the question again" title="Ask the question again">
              <RotateCcw size={18} />
            </button>
            <span className="divider" />
            <button type="button" className="ctrl ctrl-leave" onClick={leave} aria-label="Leave interview">
              <PhoneOff size={16} /> Leave
            </button>
          </div>

          <div className="controls-right">
            {!isLast && (
              <button type="button" className="btn btn-quiet btn-small" onClick={endEarly} disabled={phase !== "answering"} title="Stop here and analyse what you have answered so far">
                <Flag size={13} /> End early
              </button>
            )}
            <button type="button" className="btn btn-orange" onClick={nextQuestion} disabled={phase !== "answering"}>
              {phase === "asking" ? "Asking…" : isLast ? "Finish interview" : "Next question"} <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </Shell>
  );
}
