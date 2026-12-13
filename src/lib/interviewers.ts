import type { InterviewerId } from "./types";

export type Interviewer = {
  id: InterviewerId;
  name: string;
  title: string;
  blurb: string;
  photo: string;
  voiceHint: "female" | "male";
};

export const INTERVIEWERS: Record<InterviewerId, Interviewer> = {
  meera: {
    id: "meera",
    name: "Meera Iyer",
    title: "Hiring Manager",
    blurb: "Warm and structured. Probes for detail.",
    photo: "/images/interviewer-meera.svg",
    voiceHint: "female",
  },
  arjun: {
    id: "arjun",
    name: "Arjun Rao",
    title: "Engineering Manager",
    blurb: "Calm and direct. Loves trade-offs.",
    photo: "/images/interviewer-arjun.svg",
    voiceHint: "male",
  },
};
