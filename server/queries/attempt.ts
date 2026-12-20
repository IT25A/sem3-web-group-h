import {randomInt} from "node:crypto";
import type {PoolClient} from "pg";
import {pool} from "@/db";
import {HttpError} from "../errors";
import {shuffleSeeded} from "../shuffle";
import type {
    AnswerRow,
    Attempt,
    CurrentQuestion,
    QuestionRow,
    QuizRow,
    StartAttemptInput,
    SubmitAnswerInput,
    SubmitAnswerResult,
    UserAttemptRow,
    LeaderboardEntry,
} from "../types";
import {inTransaction} from "./quiz";

// a running attempt is deleted this many minutes after started_at
const ATTEMPT_MINUTES = 15;

type Db = Pick<PoolClient, "query">;

/** Converts an attempt row to the API format. expiresAt is null once the attempt is finished. */
function toAttempt(row: UserAttemptRow): Attempt {
    return {
        id: row.user_attempt_id,
        userId: row.user_id,
        quizId: row.quiz_id,
        score: row.score,
        totalQuestions: row.total_questions,
        shuffled: row.shuffle_seed !== null,
        isShared: row.is_shared,
        startedAt: row.started_at.toISOString(),
        completedAt: row.completed_at?.toISOString() ?? null,
        expiresAt: row.completed_at
            ? null
            : new Date(row.started_at.getTime() + ATTEMPT_MINUTES * 60_000).toISOString(),
    };
}

/**
 * Loads an attempt of the user, lock = true also locks the row until the end of the transaction.
 * Throws 404 if it does not exist, belongs to someone else or has expired.
 */
async function loadAttempt(db: Db, userId: string, attemptId: number, lock = false): Promise<UserAttemptRow> {
    const {rows} = await db.query<UserAttemptRow>(
        `SELECT * FROM user_attempt
         WHERE user_attempt_id = $1 AND user_id = $2
           AND (completed_at IS NOT NULL OR started_at > clock_timestamp() - make_interval(mins => $3))
         ${lock ? "FOR UPDATE" : ""}`,
        [attemptId, userId, ATTEMPT_MINUTES],
    );
    if (rows.length === 0) throw new HttpError(404, "attempt not found or expired");
    return rows[0];
}

// The versions of questions and answers that were current at started_at of the attempt.
// started_at is compared in SQL, a JS Date would cut the microseconds.

/** Returns the first question by position that the attempt has not answered yet, undefined if none is left. */
async function nextQuestion(db: Db, attemptId: number): Promise<QuestionRow | undefined> {
    const {rows} = await db.query<QuestionRow>(
        `SELECT q.*
         FROM user_attempt a
         JOIN question q ON q.quiz_id = a.quiz_id
                        AND q.created_at <= a.started_at
                        AND (q.deprecated_at IS NULL OR q.deprecated_at > a.started_at)
         WHERE a.user_attempt_id = $1
           AND NOT EXISTS (SELECT 1 FROM user_answer ua
                           WHERE ua.user_attempt_id = a.user_attempt_id AND ua.question_id = q.question_id)
         ORDER BY q.position
         LIMIT 1`,
        [attemptId],
    );
    return rows[0];
}

/** Returns the answers of a question by position, shuffled if the attempt has a seed. */
async function answersOf(db: Db, attempt: UserAttemptRow, questionId: number): Promise<AnswerRow[]> {
    const {rows} = await db.query<AnswerRow>(
        `SELECT an.*
         FROM user_attempt a
         JOIN answer an ON an.question_id = $2
                       AND an.created_at <= a.started_at
                       AND (an.deprecated_at IS NULL OR an.deprecated_at > a.started_at)
         WHERE a.user_attempt_id = $1
         ORDER BY an.position`,
        [attempt.user_attempt_id, questionId],
    );
    return attempt.shuffle_seed === null ? rows : shuffleSeeded(rows, attempt.shuffle_seed ^ questionId);
}

/** Returns how many questions the attempt has already answered. */
async function answeredCount(db: Db, attemptId: number): Promise<number> {
    const {rows} = await db.query<{n: number}>(
        "SELECT COUNT(*)::int AS n FROM user_answer WHERE user_attempt_id = $1",
        [attemptId],
    );
    return rows[0].n;
}

// ---------- operations ----------

/**
 * Starts an attempt, or returns the running one of the quiz (created = false).
 * Throws 404 if the user cannot see the quiz and 409 if it has no questions.
 */
export function startAttempt(
    userId: string,
    quizId: number,
    input: StartAttemptInput,
): Promise<{attempt: Attempt; created: boolean}> {
    return inTransaction(async (db) => {
        // share lock: edits of the quiz wait, so total_questions matches the questions the attempt sees
        const quiz = await db.query<Pick<QuizRow, "user_id" | "is_public">>(
            "SELECT user_id, is_public FROM quiz WHERE quiz_id = $1 FOR SHARE",
            [quizId],
        );
        const row = quiz.rows[0];
        if (!row || (!row.is_public && row.user_id !== userId)) throw new HttpError(404, "quiz not found");

        const running = await db.query<UserAttemptRow>(
            `SELECT * FROM user_attempt
             WHERE user_id = $1 AND quiz_id = $2 AND completed_at IS NULL
               AND started_at > clock_timestamp() - make_interval(mins => $3)
             ORDER BY started_at DESC
             LIMIT 1`,
            [userId, quizId, ATTEMPT_MINUTES],
        );
        if (running.rows.length > 0) return {attempt: toAttempt(running.rows[0]), created: false};

        const count = await db.query<{n: number}>(
            "SELECT COUNT(*)::int AS n FROM question WHERE quiz_id = $1 AND deprecated_at IS NULL",
            [quizId],
        );
        if (count.rows[0].n === 0) throw new HttpError(409, "quiz has no questions");

        const seed = input.shuffled ? randomInt(1, 2 ** 31 - 1) : null;
        const {rows} = await db.query<UserAttemptRow>(
            `INSERT INTO user_attempt (user_id, quiz_id, total_questions, shuffle_seed)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [userId, quizId, count.rows[0].n, seed],
        );
        return {attempt: toAttempt(rows[0]), created: true};
    });
}

/** Returns the next unanswered question without the solution. Throws 409 if the attempt is finished. */
export async function getCurrentQuestion(userId: string, attemptId: number): Promise<CurrentQuestion> {
    const attempt = await loadAttempt(pool, userId, attemptId);
    if (attempt.completed_at) throw new HttpError(409, "attempt is finished");
    const question = await nextQuestion(pool, attemptId);
    if (!question) throw new HttpError(409, "attempt is finished");
    const answers = await answersOf(pool, attempt, question.question_id);
    return {
        id: question.question_id,
        text: question.question_text,
        position: question.position,
        number: (await answeredCount(pool, attemptId)) + 1,
        total: attempt.total_questions,
        // the shown order is the position, isRight stays on the server
        answers: answers.map((a, i) => ({id: a.answer_id, text: a.answer_text, position: i})),
    };
}

/**
 * Saves the answer to the current question and returns if it was right, the right answer and the new score.
 * The answer to the last question finishes the attempt.
 */
export function submitAnswer(
    userId: string,
    attemptId: number,
    input: SubmitAnswerInput,
): Promise<SubmitAnswerResult> {
    return inTransaction(async (db) => {
        // lock the attempt, a double click waits and then sees the question as answered
        const attempt = await loadAttempt(db, userId, attemptId, true);
        if (attempt.completed_at) throw new HttpError(409, "attempt is finished");
        const question = await nextQuestion(db, attemptId);
        if (!question) throw new HttpError(409, "attempt is finished");
        if (question.question_id !== input.questionId) throw new HttpError(409, "not the current question");

        const answers = await answersOf(db, attempt, question.question_id);
        const picked = answers.find((a) => a.answer_id === input.answerId);
        if (!picked) throw new HttpError(400, "answerId does not belong to the question");
        const right = answers.find((a) => a.is_right);
        if (!right) throw new HttpError(500, "question has no right answer");

        await db.query(
            `INSERT INTO user_answer (user_attempt_id, question_id, answer_id) VALUES ($1, $2, $3)`,
            [attemptId, question.question_id, picked.answer_id],
        );
        const finished = (await answeredCount(db, attemptId)) >= attempt.total_questions;
        const isRight = picked.answer_id === right.answer_id;
        const {rows} = await db.query<Pick<UserAttemptRow, "score">>(
            `UPDATE user_attempt
             SET score = score + $2,
                 completed_at = CASE WHEN $3::boolean THEN clock_timestamp() END
             WHERE user_attempt_id = $1
             RETURNING score`,
            [attemptId, isRight ? 1 : 0, finished],
        );
        return {isRight, rightAnswerId: right.answer_id, score: rows[0].score, finished};
    });
}

/** Puts the result of a finished attempt on the leaderboard. Throws 409 if the attempt is still running. */
export function shareAttempt(userId: string, attemptId: number): Promise<void> {
    return inTransaction(async (db) => {
        const attempt = await loadAttempt(db, userId, attemptId, true);
        if (!attempt.completed_at) throw new HttpError(409, "attempt is not finished");
        await db.query("UPDATE user_attempt SET is_shared = TRUE WHERE user_attempt_id = $1", [attemptId]);
    });
}

/** Deletes expired running attempts, and deprecated rows that no attempt can see or has answered. */
export function purgeExpired(): Promise<void> {
    return inTransaction(async (db) => {
        await db.query(
            `DELETE FROM user_attempt
             WHERE completed_at IS NULL AND started_at < clock_timestamp() - make_interval(mins => $1)`,
            [ATTEMPT_MINUTES],
        );
        await db.query(
            `DELETE FROM answer an
             WHERE an.deprecated_at < clock_timestamp() - make_interval(mins => $1)
               AND NOT EXISTS (SELECT 1 FROM user_answer ua WHERE ua.answer_id = an.answer_id)`,
            [ATTEMPT_MINUTES],
        );
        await db.query(
            `DELETE FROM question q
             WHERE q.deprecated_at < clock_timestamp() - make_interval(mins => $1)
               AND NOT EXISTS (SELECT 1 FROM user_answer ua WHERE ua.question_id = q.question_id)`,
            [ATTEMPT_MINUTES],
        );
    });
}


/**
 * Returns the best shared result per user for a quiz, ordered by percentage.
 * Private quizzes are visible only to their creator, matching quiz-play access.
 */
export async function getLeaderboardForQuiz(userId: string, quizId: number): Promise<LeaderboardEntry[]> {
    const quiz = await pool.query<{user_id: string; is_public: boolean}>(
        "SELECT user_id, is_public FROM quiz WHERE quiz_id = $1",
        [quizId],
    );
    const quizRow = quiz.rows[0];
    if (!quizRow || (!quizRow.is_public && quizRow.user_id !== userId)) {
        throw new HttpError(404, "quiz not found");
    }

    const {rows} = await pool.query<{
        user_id: string;
        user_name: string;
        score: number;
        total_questions: number;
        percentage: number;
        rank: number;
    }>(
        `WITH best_per_user AS (
            SELECT DISTINCT ON (ua.user_id)
                ua.user_id,
                u.name AS user_name,
                ua.score,
                ua.total_questions,
                ROUND(ua.score::numeric * 100 / ua.total_questions)::int AS percentage
            FROM user_attempt ua
            JOIN "user" u ON u.id = ua.user_id
            WHERE ua.quiz_id = $1
              AND ua.is_shared = TRUE
              AND ua.completed_at IS NOT NULL
            ORDER BY ua.user_id,
                     ua.score::numeric / ua.total_questions DESC,
                     ua.completed_at ASC
        ), ranked AS (
            SELECT *, RANK() OVER (ORDER BY score::numeric / total_questions DESC) AS rank
            FROM best_per_user
        )
        SELECT user_id, user_name, score, total_questions, percentage, rank::int
        FROM ranked
        ORDER BY rank, user_name ASC`,
        [quizId],
    );

    return rows.map((row) => ({
        rank: row.rank,
        userId: row.user_id,
        userName: row.user_name,
        score: row.score,
        totalQuestions: row.total_questions,
        percentage: row.percentage,
    }));
}
