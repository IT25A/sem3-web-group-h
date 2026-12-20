import type {NextFunction, Request, Response} from "express";
import {APIError} from "better-auth";

/** Error with an HTTP status, errorHandler sends both to the client. */
export class HttpError extends Error {
    /** status is the HTTP status code, message is sent to the client as error. */
    constructor(public status: number, message: string) {
        super(message);
    }
}

/**
 * Sends HttpError and Better Auth errors as JSON, all other errors go to the default handler of Express.
 * Has to be mounted after all routes.
 */
export function errorHandler(err: unknown, _req: Request, res: Response, next: NextFunction) {
    if (err instanceof HttpError) {
        res.status(err.status).json({error: err.message});
        return;
    }
    if (err instanceof APIError) {
        res.status(err.statusCode).json({error: err.message});
        return;
    }

    next(err);
}
