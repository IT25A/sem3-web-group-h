import type {Request} from "express";
import {fromNodeHeaders} from "better-auth/node";
import {auth} from "@/lib/auth";
import {HttpError} from "./errors";

type User = typeof auth.$Infer.Session.user

/** Returns the logged-in user of the request. Throws 401 if there is no valid session. */
export async function requireUser(req: Request): Promise<User> {
    const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
    });
    if (!session) throw new HttpError(401, "not logged in");
    return session.user;
}
