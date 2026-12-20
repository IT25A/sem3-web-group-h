// Types of the quiz backend.
// *Row: one row of a table as pg returns it (snake_case, timestamptz as Date).
// Plain names: JSON shape of the API (camelCase, timestamps as ISO strings).
// *Input: request bodies, already validated.

// ---------- database rows (db/init/02-quiz.sql) ----------

export interface QuizRow {
    quiz_id: number;
    quiz_name: string;
    description: string | null;
    user_id: string;
    is_public: boolean;
    created_at: Date;
}

export interface QuestionRow {
    question_id: number;
    question_text: string;
    quiz_id: number;
    position: number;
    created_at: Date;
    deprecated_at: Date | null; // null = current version
}

export interface AnswerRow {
    answer_id: number;
    answer_text: string;
    question_id: number;
    is_right: boolean;
    position: number;
    created_at: Date;
    deprecated_at: Date | null; // null = current version
}

export interface UserAttemptRow {
    user_attempt_id: number;
    user_id: string;
    quiz_id: number;
    score: number;
    total_questions: number;
    shuffle_seed: number | null; // null = answers in the created order
    is_shared: boolean;
    started_at: Date;
    completed_at: Date | null;
}

// ---------- API responses ----------

export interface Answer {
    id: number;
    text: string;
    isRight: boolean;
    position: number;
}

// answer as a player sees it, without the solution
export type PlayAnswer = Omit<Answer, "isRight">;

export interface Question {
    id: number;
    text: string;
    position: number;
    answers: Answer[];
}

export interface PlayQuestion extends Omit<Question, "answers"> {
    answers: PlayAnswer[];
}

export interface Quiz {
    id: number;
    name: string;
    description: string | null;
    userId: string;
    isPublic: boolean;
    createdAt: string;
}

// quiz in a list, with the number of questions
export interface QuizSummary extends Quiz {
    questionCount: number;
}

// quiz for the owner, with solutions
export interface QuizDetail extends Quiz {
    questions: Question[];
}

export interface Attempt {
    id: number;
    userId: string;
    quizId: number;
    score: number;
    totalQuestions: number;
    shuffled: boolean;
    isShared: boolean;
    startedAt: string;
    completedAt: string | null; // null while the attempt is running
    expiresAt: string | null; // running attempts are deleted then, null once completed
}

// the question an attempt has to answer next
export interface CurrentQuestion extends PlayQuestion {
    number: number; // 1 based
    total: number;
}

// result of a submitted answer
export interface SubmitAnswerResult {
    isRight: boolean;
    rightAnswerId: number;
    score: number; // score of the attempt after this answer
    finished: boolean; // true after the last question
}

/** Best publicly shared result of one user for a quiz. */
export interface LeaderboardEntry {
    rank: number;
    userId: string;
    userName: string;
    score: number;
    totalQuestions: number;
    percentage: number;
}

// ---------- request bodies ----------

export interface CreateAnswerInput {
    text: string;
    isRight: boolean;
    position?: number; // defaults to the end of the list
}

export interface CreateQuestionInput {
    text: string;
    position?: number; // defaults to the end of the list
    answers: CreateAnswerInput[];
}

export interface CreateQuizInput {
    name: string;
    description?: string | null;
    isPublic?: boolean; // defaults to false
    questions?: CreateQuestionInput[];
}



export interface StartAttemptInput {
    shuffled?: boolean; // shuffles the answers once per attempt, defaults to false
}

export interface SubmitAnswerInput {
    questionId: number;
    answerId: number;
}
