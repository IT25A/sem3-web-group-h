import type {Express} from "express";
import swaggerJsdoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";

// shared components, used by the @openapi comments of all routes
/**
 * @openapi
 * components:
 *   securitySchemes:
 *     session:
 *       type: apiKey
 *       in: cookie
 *       name: better-auth.session_token
 *   schemas:
 *     User:
 *       type: object
 *       required: [id, name, email, emailVerified, createdAt, updatedAt]
 *       properties:
 *         id: { type: string }
 *         name: { type: string }
 *         email: { type: string, format: email }
 *         emailVerified: { type: boolean }
 *         image: { type: [string, "null"] }
 *         createdAt: { type: string, format: date-time }
 *         updatedAt: { type: string, format: date-time }
 *     Answer:
 *       type: object
 *       required: [id, text, isRight, position]
 *       properties:
 *         id: { type: integer }
 *         text: { type: string }
 *         isRight: { type: boolean }
 *         position: { type: integer, minimum: 0 }
 *     Question:
 *       type: object
 *       required: [id, text, position, answers]
 *       properties:
 *         id: { type: integer }
 *         text: { type: string }
 *         position: { type: integer, minimum: 0 }
 *         answers:
 *           type: array
 *           items: { $ref: "#/components/schemas/Answer" }
 *     QuizSummary:
 *       description: A quiz in a list, with the number of its current questions
 *       allOf:
 *         - $ref: "#/components/schemas/Quiz"
 *         - type: object
 *           required: [questionCount]
 *           properties:
 *             questionCount: { type: integer }
 *     Quiz:
 *       type: object
 *       required: [id, name, description, userId, isPublic, createdAt]
 *       properties:
 *         id: { type: integer }
 *         name: { type: string }
 *         description: { type: [string, "null"] }
 *         userId: { type: string }
 *         isPublic: { type: boolean }
 *         createdAt: { type: string, format: date-time }
 *     QuizDetail:
 *       allOf:
 *         - $ref: "#/components/schemas/Quiz"
 *         - type: object
 *           required: [questions]
 *           properties:
 *             questions:
 *               type: array
 *               items: { $ref: "#/components/schemas/Question" }
 *     CreateAnswerInput:
 *       type: object
 *       required: [text, isRight]
 *       properties:
 *         text: { type: string, minLength: 1, maxLength: 1000 }
 *         isRight: { type: boolean }
 *         position: { type: integer, minimum: 0, description: "Defaults to the index in the array" }
 *     CreateQuestionInput:
 *       type: object
 *       required: [text, answers]
 *       properties:
 *         text: { type: string, minLength: 1, maxLength: 1000 }
 *         position: { type: integer, minimum: 0, description: "Defaults to the index in the array, or to the end of the quiz" }
 *         answers:
 *           type: array
 *           minItems: 2
 *           maxItems: 8
 *           description: Exactly one answer has isRight true
 *           items: { $ref: "#/components/schemas/CreateAnswerInput" }
 *     CreateQuizInput:
 *       type: object
 *       required: [name]
 *       properties:
 *         name: { type: string, minLength: 1, maxLength: 200 }
 *         description: { type: [string, "null"] }
 *         isPublic: { type: boolean, default: false }
 *         questions:
 *           type: array
 *           items: { $ref: "#/components/schemas/CreateQuestionInput" }
 *     PlayAnswer:
 *       type: object
 *       required: [id, text, position]
 *       properties:
 *         id: { type: integer }
 *         text: { type: string }
 *         position: { type: integer, minimum: 0, description: Shown order, the solution is not part of it }
 *     CurrentQuestion:
 *       type: object
 *       required: [id, text, position, number, total, answers]
 *       properties:
 *         id: { type: integer }
 *         text: { type: string }
 *         position: { type: integer, minimum: 0 }
 *         number: { type: integer, minimum: 1, description: Number of this question in the attempt }
 *         total: { type: integer, minimum: 1 }
 *         answers:
 *           type: array
 *           items: { $ref: "#/components/schemas/PlayAnswer" }
 *     Attempt:
 *       type: object
 *       required: [id, userId, quizId, score, totalQuestions, shuffled, isShared, startedAt, completedAt, expiresAt]
 *       properties:
 *         id: { type: integer }
 *         userId: { type: string }
 *         quizId: { type: integer }
 *         score: { type: integer, minimum: 0 }
 *         totalQuestions: { type: integer, minimum: 1 }
 *         shuffled: { type: boolean }
 *         isShared: { type: boolean }
 *         startedAt: { type: string, format: date-time }
 *         completedAt: { type: [string, "null"], format: date-time }
 *         expiresAt: { type: [string, "null"], format: date-time, description: "A running attempt is deleted then, null once completed" }
 *     StartAttemptInput:
 *       type: object
 *       properties:
 *         shuffled: { type: boolean, default: false, description: Shuffles the answers once per attempt }
 *     SubmitAnswerInput:
 *       type: object
 *       required: [questionId, answerId]
 *       properties:
 *         questionId: { type: integer }
 *         answerId: { type: integer }
 *     SubmitAnswerResult:
 *       type: object
 *       required: [isRight, rightAnswerId, score, finished]
 *       properties:
 *         isRight: { type: boolean }
 *         rightAnswerId: { type: integer }
 *         score: { type: integer, description: Score of the attempt after this answer }
 *         finished: { type: boolean, description: True after the last question }
 *     Message:
 *       type: object
 *       required: [message]
 *       properties:
 *         message: { type: string }
 *     Error:
 *       type: object
 *       required: [error]
 *       properties:
 *         error: { type: string }
 */
/** Builds the OpenAPI spec from the route comments and serves Swagger UI at /backend/docs. */
export function setupDocs(app: Express) {
    const spec = swaggerJsdoc({
        definition: {
            openapi: "3.2.1",
            info: {title: "Quahut API", version: "0.1.0"},
        },
        apis: ["./server/**/*.ts"], // relative to the project root
    });
    app.use("/backend/docs", swaggerUi.serve, swaggerUi.setup(spec));
}
