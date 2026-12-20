import {Router, type Request, type Response} from "express";
import {requireUser} from "../auth";
import {HttpError} from "../errors";
import {getCurrentQuestion, shareAttempt, submitAnswer} from "../queries/attempt";
import type {CurrentQuestion, SubmitAnswerInput, SubmitAnswerResult} from "../types";

// mounted at /backend/attempts, an attempt is started with POST /backend/quizzes/{quizId}/attempts
export const attemptsRouter = Router();

/** Converts an id from the URL to a number. Throws 400 if it is not a positive integer. */
function id(value: string | string[], field: string): number {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < 1) throw new HttpError(400, `${field} must be an integer`);
    return n;
}

/** Validates the body of POST /backend/attempts/{attemptId}/answers. */
function parseSubmitAnswer(raw: unknown): SubmitAnswerInput {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
        throw new HttpError(400, "body must be a JSON object");
    }
    const {questionId, answerId} = raw as Record<string, unknown>;
    if (!Number.isSafeInteger(questionId) || !Number.isSafeInteger(answerId)) {
        throw new HttpError(400, "questionId and answerId must be integers");
    }
    return {questionId: questionId as number, answerId: answerId as number};
}

/**
 * @openapi
 * /backend/attempts/{attemptId}/question:
 *   get:
 *     summary: Returns the next unanswered question of an attempt
 *     description: |
 *       Only the next question is ever returned, so questions cannot be skipped or read ahead.
 *       The answers carry no isRight. They are in the created order, or shuffled if the attempt was started with shuffled true.
 *       The question shows the version that was current when the attempt started, even if the author changed it since.
 *     security:
 *       - session: []
 *     parameters:
 *       - in: path
 *         name: attemptId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: The current question
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/CurrentQuestion" }
 *       400:
 *         description: Invalid attemptId
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "attemptId must be an integer" }
 *       401:
 *         description: Not logged in
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "not logged in" }
 *       404:
 *         description: The attempt does not exist, belongs to another user, or was deleted 15 minutes after its start
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "attempt not found or expired" }
 *       409:
 *         description: All questions are answered
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "attempt is finished" }
 */
attemptsRouter.get("/:attemptId/question", async (req: Request, res: Response) => {
    const user = await requireUser(req);
    const question: CurrentQuestion = await getCurrentQuestion(user.id, id(req.params.attemptId, "attemptId"));
    res.json(question);
});

/**
 * @openapi
 * /backend/attempts/{attemptId}/answers:
 *   post:
 *     summary: Answers the current question of an attempt
 *     description: |
 *       The server checks the answer and returns whether it was right and which answer was right.
 *       questionId has to be the current question, answers cannot be changed afterwards.
 *       The answer to the last question finishes the attempt (finished true).
 *     security:
 *       - session: []
 *     parameters:
 *       - in: path
 *         name: attemptId
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: "#/components/schemas/SubmitAnswerInput" }
 *           example: { questionId: 12, answerId: 40 }
 *     responses:
 *       201:
 *         description: The answer is saved, the body is its result
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/SubmitAnswerResult" }
 *       400:
 *         description: Invalid attemptId or body, or the answer belongs to another question
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             examples:
 *               badBody: { value: { error: "questionId and answerId must be integers" } }
 *               wrongAnswer: { value: { error: "answerId does not belong to the question" } }
 *       401:
 *         description: Not logged in
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "not logged in" }
 *       404:
 *         description: The attempt does not exist, belongs to another user, or was deleted 15 minutes after its start
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "attempt not found or expired" }
 *       409:
 *         description: The attempt is finished, or questionId is not the current question
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             examples:
 *               finished: { value: { error: "attempt is finished" } }
 *               notCurrent: { value: { error: "not the current question" } }
 */
attemptsRouter.post("/:attemptId/answers", async (req: Request, res: Response) => {
    const user = await requireUser(req);
    const attemptId = id(req.params.attemptId, "attemptId");
    const input = parseSubmitAnswer(req.body);
    const result: SubmitAnswerResult = await submitAnswer(user.id, attemptId, input);
    res.status(201).json(result);
});

/**
 * @openapi
 * /backend/attempts/{attemptId}:
 *   patch:
 *     summary: Puts the result of a finished attempt on the leaderboard
 *     description: Sets isShared to true. Repeating the request changes nothing. Only finished attempts can be shared.
 *     security:
 *       - session: []
 *     parameters:
 *       - in: path
 *         name: attemptId
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [isShared]
 *             properties:
 *               isShared: { type: boolean, enum: [true] }
 *     responses:
 *       204:
 *         description: Shared, no body
 *       400:
 *         description: Invalid attemptId, or the body is not isShared true
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "attemptId must be an integer" }
 *       401:
 *         description: Not logged in
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "not logged in" }
 *       404:
 *         description: The attempt does not exist, belongs to another user, or was deleted 15 minutes after its start
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "attempt not found or expired" }
 *       409:
 *         description: The attempt is still running
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "attempt is not finished" }
 */
attemptsRouter.patch("/:attemptId", async (req: Request, res: Response) => {
    const user = await requireUser(req);
    // sharing cannot be undone, so true is the only accepted value
    if (req.body?.isShared !== true) throw new HttpError(400, "isShared must be true");
    await shareAttempt(user.id, id(req.params.attemptId, "attemptId"));
    res.status(204).end();
});
