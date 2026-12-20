import {Router, type Request, type Response} from "express";
import {fromNodeHeaders} from "better-auth/node";
import {auth} from "@/lib/auth";
import {requireUser} from "../auth";
import {HttpError} from "../errors";
import { getQuizzesForUser } from "../queries/quiz";

// mounted at /backend/user
export const userRouter = Router();

/**
 * @openapi
 * /backend/user:
 *   get:
 *     summary: Returns the logged-in user
 *     security:
 *       - session: []
 *     responses:
 *       200:
 *         description: The user
 *         content:
 *           application/json:
 *             schema:
 *               $ref: "#/components/schemas/User"
 *       401:
 *         description: Not logged in
 */
userRouter.get("/", async (req: Request, res: Response) => {
    res.json(await requireUser(req));
});

/**
 * @openapi
 * /backend/user/password:
 *   put:
 *     summary: Changes the password of the logged-in user
 *     description: All sessions are revoked and a new session cookie is set.
 *     security:
 *       - session: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [currentPassword, newPassword]
 *             properties:
 *               currentPassword: { type: string, format: password }
 *               newPassword: { type: string, format: password, minLength: 8, maxLength: 128 }
 *     responses:
 *       200:
 *         description: Password changed
 *         headers:
 *           Set-Cookie:
 *             description: New session cookie
 *             schema: { type: string }
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Message" }
 *             example: { message: "password changed successfully" }
 *       400:
 *         description: Missing fields, wrong current password, or new password rejected (for example too short)
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             examples:
 *               badBody: { value: { error: "currentPassword and newPassword must be strings" } }
 *               wrongPassword: { value: { error: "Invalid password" } }
 *               tooShort: { value: { error: "Password too short" } }
 *       401:
 *         description: Not logged in
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "not logged in" }
 */
userRouter.put("/password", async (req: Request, res: Response) => {
    await requireUser(req);
    // req.body is undefined if the request has no JSON body
    const {currentPassword, newPassword} = req.body ?? {};
    if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
        throw new HttpError(400, "currentPassword and newPassword must be strings");
    }
    const {headers} = await auth.api.changePassword({
        body: {
            newPassword: newPassword, // required, The new password to set
            currentPassword: currentPassword, // required, The current user password
            revokeOtherSessions: true, // When set to true, all other active sessions for this user will be invalidated
        },
        returnHeaders: true,
        // This endpoint requires session cookies.
        headers: fromNodeHeaders(req.headers),
    });
    res.setHeader("Set-Cookie", headers.getSetCookie());
    res.status(200).json({message: "password changed successfully"});
});

/**
 * @openapi
 * /backend/user/email:
 *   put:
 *     summary: Changes the email of the logged-in user
 *     description: No verification mail is sent. The address is stored in lower case and other sessions stay valid. If the address belongs to another account, the response is 200 and nothing changes.
 *     security:
 *       - session: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [newEmail]
 *             properties:
 *               newEmail: { type: string, format: email }
 *     responses:
 *       200:
 *         description: Request accepted. Set-Cookie is sent only if the email was changed.
 *         headers:
 *           Set-Cookie:
 *             description: Updated session cookie
 *             schema: { type: string }
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Message" }
 *             example: { message: "email changed successfully" }
 *       400:
 *         description: newEmail is missing or not a string, or equals the current one. An invalid email address returns an HTML error page.
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             examples:
 *               badBody: { value: { error: "newEmail must be a string" } }
 *               sameEmail: { value: { error: "Email is the same" } }
 *       401:
 *         description: Not logged in
 *         content:
 *           application/json:
 *             schema: { $ref: "#/components/schemas/Error" }
 *             example: { error: "not logged in" }
 */
userRouter.put("/email", async (req: Request, res: Response) => {
    await requireUser(req);
    const {newEmail} = req.body ?? {};
    if (typeof newEmail !== "string") {
        throw new HttpError(400, "newEmail must be a string");
    }
    const {headers} = await auth.api.changeEmail({
        body: {
            newEmail: newEmail,
        },
        headers: fromNodeHeaders(req.headers),
        returnHeaders: true
    });
    res.setHeader("Set-Cookie", headers.getSetCookie());
    res.status(200).json({message: "email changed successfully"});
})


/**
 * @openapi
 * /backend/user/quizzes:
 *   get:
 *     summary: Returns all quizzes created by the logged-in user
 *     security:
 *       - session: []
 *     responses:
 *       200:
 *         description: List of the user's quizzes
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: "#/components/schemas/QuizSummary"
 *       401:
 *         description: Not logged in
 */
userRouter.get("/quizzes", async (req: Request, res: Response) => {
    const user = await requireUser(req);

    const quizzes = await getQuizzesForUser(user.id);

    res.json(quizzes);
});
