import {Router, type Request, type Response} from "express";
import {requireUser} from "../auth";
import {HttpError} from "../errors";
import {getLeaderboardForQuiz, startAttempt} from "../queries/attempt";
import {
    createQuizWithQuestions,
    deleteQuiz,
    getPublicQuizzes,
} from "../queries/quiz";
import type {
    CreateAnswerInput,
    CreateQuestionInput,
    CreateQuizInput,
    Attempt,
    QuizDetail,
    StartAttemptInput,
    LeaderboardEntry,
} from "../types";

// mounted at /backend/quizzes
export const quizzesRouter = Router();

const MAX_NAME = 200;
const MIN_ANSWERS = 2;
const MAX_ANSWERS = 8;

// ---------- validation, throws HttpError(400) ----------

/** Checks for a JSON object, null and arrays do not count. */
function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Returns value if it is a non-empty string with at most max characters, otherwise throws 400. */
function text(value: unknown, field: string, max = 1000): string {
    if (typeof value !== "string" || value.trim() === "") {
        throw new HttpError(400, `${field} must be a non-empty string`);
    }
    if (value.length > max) throw new HttpError(400, `${field} must have at most ${max} characters`);
    return value;
}

/** Converts an id from the URL to a number. Throws 400 if it is not a positive integer. */
function id(value: string | string[], field: string): number {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < 1) throw new HttpError(400, `${field} must be an integer`);
    return n;
}

/** Returns the position, or undefined if it is missing. Throws 400 if it is not an integer >= 0. */
function optionalPosition(value: unknown, field: string): number | undefined {
    if (value === undefined) return undefined;
    if (!Number.isInteger(value) || (value as number) < 0) {
        throw new HttpError(400, `${field} must be an integer >= 0`);
    }
    return value as number;
}

/** Throws 400 if a position is used twice. Missing positions are ignored. */
function assertUnique(positions: (number | undefined)[], field: string) {
    const used = positions.filter((p): p is number => p !== undefined);
    if (new Set(used).size !== used.length) throw new HttpError(400, `${field} must be unique`);
}

/** Validates one answer of the request body. path names the field in error messages. */
function parseAnswer(raw: unknown, path: string): CreateAnswerInput {
    if (!isObject(raw)) throw new HttpError(400, `${path} must be an object`);
    if (typeof raw.isRight !== "boolean") throw new HttpError(400, `${path}.isRight must be a boolean`);
    return {
        text: text(raw.text, `${path}.text`),
        isRight: raw.isRight,
        position: optionalPosition(raw.position, `${path}.position`),
    };
}

/** Validates one question with its answers, exactly one answer has to be right. */
function parseQuestion(raw: unknown, path: string): CreateQuestionInput {
    if (!isObject(raw)) throw new HttpError(400, `${path} must be an object`);
    if (!Array.isArray(raw.answers) || raw.answers.length < MIN_ANSWERS || raw.answers.length > MAX_ANSWERS) {
        throw new HttpError(400, `${path}.answers must be an array of ${MIN_ANSWERS} to ${MAX_ANSWERS} answers`);
    }
    const answers = raw.answers.map((a, i) => parseAnswer(a, `${path}.answers[${i}]`));
    if (answers.filter((a) => a.isRight).length !== 1) {
        throw new HttpError(400, `${path}.answers must contain exactly one right answer`);
    }
    assertUnique(answers.map((a) => a.position), `${path}.answers[].position`);
    return {
        text: text(raw.text, `${path}.text`),
        position: optionalPosition(raw.position, `${path}.position`),
        answers,
    };
}

/** Validates the body of POST /backend/quizzes. */
function parseCreateQuiz(raw: unknown): CreateQuizInput {
    if (!isObject(raw)) throw new HttpError(400, "body must be a JSON object");
    if (raw.description !== undefined && raw.description !== null && typeof raw.description !== "string") {
        throw new HttpError(400, "description must be a string or null");
    }
    if (raw.isPublic !== undefined && typeof raw.isPublic !== "boolean") {
        throw new HttpError(400, "isPublic must be a boolean");
    }
    if (raw.questions !== undefined && !Array.isArray(raw.questions)) {
        throw new HttpError(400, "questions must be an array");
    }
    const questions = (raw.questions ?? []).map((q: unknown, i: number) => parseQuestion(q, `questions[${i}]`));
    assertUnique(questions.map((q: CreateQuestionInput) => q.position), "questions[].position");
    return {
        name: text(raw.name, "name", MAX_NAME),
        description: raw.description as string | null | undefined,
        isPublic: raw.isPublic as boolean | undefined,
        questions,
    };
}

// ---------- routes ----------

/**
 * @openapi
 * /backend/quizzes:
 *   post:
 *     summary: Creates a quiz
 *     description: |
 *       The quiz belongs to the logged-in user and is private unless isPublic is true.
 *       Questions are optional and can be sent now.
 *       Everything is saved in one transaction, so a failed request creates nothing.
 *       A question needs 2 to 8 answers and exactly one right answer.
 *       Without a position the questions and answers are numbered by their order in the array, starting at 0.
 *     security:
 *       - session: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: "#/components/schemas/CreateQuizInput" }
 *           example:
 *             name: "Capitals"
 *             description: "Easy European capitals"
 *             isPublic: true
 *             questions:
 *               - text: "Capital of France?"
 *                 answers:
 *                   - { text: "Paris", isRight: true }
 *                   - { text: "Lyon", isRight: false }
 *                   - { text: "Nice", isRight: false }
 *     responses:
 *       201:
 *         description: The created quiz with ids
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/QuizDetail" }
 *       400:
 *         description: Invalid body, the message names the field
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             examples:
 *               noName: { value: { error: "name must be a non-empty string" } }
 *               noRightAnswer: { value: { error: "questions[0].answers must contain exactly one right answer" } }
 *       401:
 *         description: Not logged in
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "not logged in" }
 *       409:
 *         description: A position is used twice (nothing is saved)
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "position is already used" }
 */
quizzesRouter.post("/", async (req: Request, res: Response) => {
    const user = await requireUser(req);
    const input = parseCreateQuiz(req.body);
    const quiz: QuizDetail = await createQuizWithQuestions(user.id, input);
    res.status(201).json(quiz);
});

/**
 * @openapi
 * /backend/quizzes/{quizId}:
 *   delete:
 *     summary: Deletes a quiz of the logged-in user
 *     description: Deletes the questions, answers, attempts and given answers of the quiz as well. This cannot be undone.
 *     security:
 *       - session: []
 *     parameters:
 *       - in: path
 *         name: quizId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       204:
 *         description: Deleted, no body
 *       400:
 *         description: Invalid quizId
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "quizId must be an integer" }
 *       401:
 *         description: Not logged in
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "not logged in" }
 *       403:
 *         description: The quiz belongs to another user
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "not your quiz" }
 *       404:
 *         description: The quiz does not exist
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "quiz not found" }
 */
quizzesRouter.delete("/:quizId", async (req: Request, res: Response) => {
    const user = await requireUser(req);
    await deleteQuiz(user.id, id(req.params.quizId, "quizId"));
    res.status(204).end();
});

/** Validates the body of POST /backend/quizzes/{quizId}/attempts, the body is optional. */
function parseStartAttempt(raw: unknown): StartAttemptInput {
    if (raw === undefined) return {};
    if (!isObject(raw)) throw new HttpError(400, "body must be a JSON object");
    if (raw.shuffled !== undefined && typeof raw.shuffled !== "boolean") {
        throw new HttpError(400, "shuffled must be a boolean");
    }
    return {shuffled: raw.shuffled};
}

/**
 * @openapi
 * /backend/quizzes/{quizId}/attempts:
 *   post:
 *     summary: Starts an attempt at a quiz
 *     description: |
 *       Allowed for public quizzes and for the own quizzes. The questions are fetched one by one with GET /backend/attempts/{attemptId}/question.
 *       An attempt is deleted 15 minutes after its start if it is not finished.
 *       If the user has a running attempt at this quiz, it is returned (200) instead of a new one (201), and shuffled is ignored.
 *       Repeating a quiz is allowed once the attempt is finished.
 *     security:
 *       - session: []
 *     parameters:
 *       - in: path
 *         name: quizId
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema: { $ref: "#/components/schemas/StartAttemptInput" }
 *           example: { shuffled: true }
 *     responses:
 *       200:
 *         description: The running attempt of the user
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Attempt" }
 *       201:
 *         description: The new attempt
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Attempt" }
 *       400:
 *         description: Invalid quizId or body
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "shuffled must be a boolean" }
 *       401:
 *         description: Not logged in
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "not logged in" }
 *       404:
 *         description: The quiz does not exist or is private and belongs to another user
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "quiz not found" }
 *       409:
 *         description: The quiz has no questions
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "quiz has no questions" }
 */
quizzesRouter.post("/:quizId/attempts", async (req: Request, res: Response) => {
    const user = await requireUser(req);
    const quizId = id(req.params.quizId, "quizId");
    const input = parseStartAttempt(req.body);
    const {attempt, created}: {attempt: Attempt; created: boolean} = await startAttempt(user.id, quizId, input);
    res.status(created ? 201 : 200).json(attempt);
});


/**
 * @openapi
 * /backend/quizzes:
 *   get:
 *     summary: Returns all public quizzes
 *     responses:
 *       200:
 *         description: List of public quizzes
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: "#/components/schemas/QuizSummary"
 */
quizzesRouter.get("/", async (_req: Request, res: Response) => {
    const quizzes = await getPublicQuizzes();
    res.json(quizzes);
});


/**
 * @openapi
 * /backend/quizzes/{quizId}/leaderboard:
 *   get:
 *     summary: Returns the best shared result of each user for a quiz
 *     description: Only completed attempts explicitly shared by their owners are included.
 *     security:
 *       - session: []
 *     parameters:
 *       - in: path
 *         name: quizId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Leaderboard ordered by percentage
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 required: [rank, userId, userName, score, totalQuestions, percentage]
 *                 properties:
 *                   rank: { type: integer }
 *                   userId: { type: string }
 *                   userName: { type: string }
 *                   score: { type: integer }
 *                   totalQuestions: { type: integer }
 *                   percentage: { type: integer }
 *       401:
 *         description: Not logged in
 *       404:
 *         description: Quiz not found or private and belongs to another user
 */
quizzesRouter.get("/:quizId/leaderboard", async (req: Request, res: Response) => {
    const user = await requireUser(req);
    const leaderboard: LeaderboardEntry[] = await getLeaderboardForQuiz(
        user.id,
        id(req.params.quizId, "quizId"),
    );
    res.json(leaderboard);
});
