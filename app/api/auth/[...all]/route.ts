import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

/** All Better Auth routes under /api/auth, for example login, sign-up and logout. */
export const { GET, POST } = toNextJsHandler(auth);
