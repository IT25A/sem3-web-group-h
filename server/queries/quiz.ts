import type {PoolClient} from "pg";
import {pool} from "@/db";
import {HttpError} from "../errors";
import type {
    Answer,
    AnswerRow,
    CreateQuestionInput,
    CreateQuizInput,
    Question,
    QuestionRow,
    Quiz,
    QuizDetail,
    QuizRow,
    QuizSummary,
} from "../types";


/**
 * Loads quizzes with their number of current questions, newest first.
 * whereClause is inserted into the SQL as it is, user input belongs in values.
 */
async function getQuizSummaries(
    whereClause: string,
    values: unknown[] = []
): Promise<QuizSummary[]> {

    const { rows } = await pool.query<QuizRow & {
        question_count: number;
    }>(
        `
        SELECT
            quiz.*,
            COUNT(question.question_id)::int AS question_count
        FROM quiz
        LEFT JOIN question
            ON question.quiz_id = quiz.quiz_id
            AND question.deprecated_at IS NULL
        WHERE ${whereClause}
        GROUP BY
            quiz.quiz_id,
            quiz.quiz_name,
            quiz.description,
            quiz.is_public,
            quiz.user_id,
            quiz.created_at
        ORDER BY quiz.created_at DESC
        `,
        values
    );

    return rows.map(row => ({
        ...toQuiz(row),
        questionCount: row.question_count
    }));
}

/** Returns all public quizzes. */
export function getPublicQuizzes(): Promise<QuizSummary[]> {
    return getQuizSummaries("quiz.is_public = TRUE");
}

/** Returns all quizzes created by the user, public and private. */
export function getQuizzesForUser(
    userId: string
): Promise<QuizSummary[]> {
    return getQuizSummaries(
        "quiz.user_id = $1",
        [userId]
    );
}

// ---------- row to API mapping ----------

/** Converts a quiz row to the API format. */
function toQuiz(row: QuizRow): Quiz {
    return {
        id: row.quiz_id,
        name: row.quiz_name,
        description: row.description,
        userId: row.user_id,
        isPublic: row.is_public,
        createdAt: row.created_at.toISOString(),
    };
}

/** Converts an answer row to the API format. Contains the solution (isRight). */
function toAnswer(row: AnswerRow): Answer {
    return {id: row.answer_id, text: row.answer_text, isRight: row.is_right, position: row.position};
}

/** Converts a question row and its answer rows to the API format. Contains the solution. */
function toQuestion(row: QuestionRow, answers: AnswerRow[]): Question {
    return {
        id: row.question_id,
        text: row.question_text,
        position: row.position,
        answers: answers.map(toAnswer),
    };
}

// ---------- transaction ----------

/**
 * Runs work on one connection inside a transaction and returns its result.
 * Any error rolls everything back and is thrown again, a position that is already used becomes a 409.
 */
export async function inTransaction<T>(work: (db: PoolClient) => Promise<T>): Promise<T> {
    const db = await pool.connect();
    try {
        await db.query("BEGIN");
        const result = await work(db);
        await db.query("COMMIT");
        return result;
    } catch (err) {
        await db.query("ROLLBACK").catch(() => undefined);
        // unique index on the position of the current questions or answers
        if ((err as {code?: string}).code === "23505") {
            throw new HttpError(409, "position is already used");
        }
        throw err;
    } finally {
        db.release();
    }
}

// ---------- single inserts, always inside a transaction ----------

/** Inserts a quiz without questions and returns its row. */
async function createQuiz(
    db: PoolClient,
    userId: string,
    input: {name: string; description: string | null; isPublic: boolean},
): Promise<QuizRow> {
    const {rows} = await db.query<QuizRow>(
        `INSERT INTO quiz (quiz_name, description, user_id, is_public)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [input.name, input.description, userId, input.isPublic],
    );
    return rows[0];
}

/** Inserts a question and returns its row. */
async function createQuestion(
    db: PoolClient,
    quizId: number,
    text: string,
    position: number,
): Promise<QuestionRow> {
    const {rows} = await db.query<QuestionRow>(
        `INSERT INTO question (question_text, quiz_id, position)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [text, quizId, position],
    );
    return rows[0];
}

/** Inserts an answer and returns its row. */
async function createAnswer(
    db: PoolClient,
    questionId: number,
    answer: {text: string; isRight: boolean; position: number},
): Promise<AnswerRow> {
    const {rows} = await db.query<AnswerRow>(
        `INSERT INTO answer (answer_text, question_id, is_right, position)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [answer.text, questionId, answer.isRight, answer.position],
    );
    return rows[0];
}

// ---------- composed operations ----------

/**
 * Locks the quiz row until the end of the transaction, parallel requests wait.
 * Throws 404 if the quiz does not exist and 403 if it belongs to someone else.
 */
async function lockOwnedQuiz(db: PoolClient, userId: string, quizId: number): Promise<void> {
    const quiz = await db.query<Pick<QuizRow, "user_id">>(
        "SELECT user_id FROM quiz WHERE quiz_id = $1 FOR UPDATE",
        [quizId],
    );
    if (quiz.rows.length === 0) throw new HttpError(404, "quiz not found");
    if (quiz.rows[0].user_id !== userId) throw new HttpError(403, "not your quiz");
}

/** Inserts a question with its answers. Answers without a position get their index in the list. */
async function insertQuestionWithAnswers(
    db: PoolClient,
    quizId: number,
    input: CreateQuestionInput,
    position: number,
): Promise<Question> {
    const questionRow = await createQuestion(db, quizId, input.text, position);
    const answerRows: AnswerRow[] = [];
    for (const [i, a] of input.answers.entries()) {
        answerRows.push(await createAnswer(db, questionRow.question_id, {
            text: a.text,
            isRight: a.isRight,
            position: a.position ?? i,
        }));
    }
    return toQuestion(questionRow, answerRows);
}

/** Creates a quiz with all questions and answers in one transaction, an error saves nothing. */
export function createQuizWithQuestions(userId: string, input: CreateQuizInput): Promise<QuizDetail> {
    return inTransaction(async (db) => {
        const quizRow = await createQuiz(db, userId, {
            name: input.name,
            description: input.description ?? null,
            isPublic: input.isPublic ?? false,
        });
        const questions: Question[] = [];
        for (const [i, q] of (input.questions ?? []).entries()) {
            questions.push(await insertQuestionWithAnswers(db, quizRow.quiz_id, q, q.position ?? i));
        }
        return {...toQuiz(quizRow), questions};
    });
}

/**
 * Deletes a quiz of the user with its questions, answers and attempts (ON DELETE CASCADE).
 * Throws 404 if the quiz does not exist and 403 if it belongs to someone else.
 */
export function deleteQuiz(userId: string, quizId: number): Promise<void> {
    return inTransaction(async (db) => {
        await lockOwnedQuiz(db, userId, quizId);
        await db.query("DELETE FROM quiz WHERE quiz_id = $1", [quizId]);
    });
}
