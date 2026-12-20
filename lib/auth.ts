import { betterAuth } from "better-auth";
import {pool} from "@/db";

export const auth = betterAuth({
    database: pool,
    user: {
        changeEmail: {
            enabled: true,
            updateEmailWithoutVerification: true
        }
    },
    emailAndPassword: {
        enabled: true,

    },
})