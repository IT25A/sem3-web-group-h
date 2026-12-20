import express from "express";
import {toNodeHandler} from "better-auth/node";
import {auth} from "@/lib/auth";
import {setupDocs} from "./docs";
import {errorHandler} from "./errors";
import {purgeExpired} from "./queries/attempt";
import {attemptsRouter} from "./routes/attempts";
import {quizzesRouter} from "./routes/quizzes";
import {userRouter} from "./routes/user";

const app = express();
const port = 8000;

app.all('/api/auth/{*any}', toNodeHandler(auth));

// Mount body-parsing middleware after the Better Auth handler.
app.use(express.json());
setupDocs(app);

app.use("/backend/user", userRouter);
app.use("/backend/quizzes", quizzesRouter);
app.use("/backend/attempts", attemptsRouter);

// error handler has to come after all routes
app.use(errorHandler);

/** running attempts older than 15 minutes and deprecated questions nobody can see anymore */
const purge = () => purgeExpired().catch((err) => console.error("purge failed", err));
purge();
setInterval(purge, 60_000).unref();

app.listen(port, () => {
    console.log(`Backend listening on port ${port}`);
});
