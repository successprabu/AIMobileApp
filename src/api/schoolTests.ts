/** Online tests for children (school server: server/quizzes.mjs). The phone never gets the right answers before marking. */
import { schoolHttp } from "./school";

export interface QuizReview {
  text: string;
  options: string[];
  answer: number;
  chosen: number | null;
}
export interface QuizResult {
  submittedAt: string | null;
  startedAt: string;
  score: number | null;
  total: number;
  correct: number | null;
  percent: number | null;
  review: QuizReview[] | null;
  answersLater: boolean;
}
export interface ParentQuiz {
  schoolId: string;
  studentId: string;
  studentName: string;
  id: string;
  title: string;
  subject: string;
  className: string;
  instructions: string;
  durationMin: number;
  opensAt: string;
  closesAt: string;
  questionCount: number;
  totalMarks: number;
  state: "open" | "started" | "done" | "missed";
  result: QuizResult | null;
}
export interface QuizPaper {
  startedAt: string;
  endsAt: string;
  questions: { text: string; options: string[]; marks: number }[];
}

const q = (sid: string, id: string) => `/parent/quizzes/${encodeURIComponent(sid)}/${encodeURIComponent(id)}`;

export async function parentQuizzes(): Promise<ParentQuiz[]> {
  return (await schoolHttp.get<{ items: ParentQuiz[] }>("/parent/quizzes")).data.items;
}
export async function startQuiz(sid: string, id: string, studentId: string): Promise<QuizPaper> {
  return (await schoolHttp.post<QuizPaper>(`${q(sid, id)}/start`, { studentId })).data;
}
export async function submitQuiz(sid: string, id: string, studentId: string, answers: (number | null)[]): Promise<QuizResult> {
  return (await schoolHttp.post<{ result: QuizResult }>(`${q(sid, id)}/submit`, { studentId, answers })).data.result;
}
