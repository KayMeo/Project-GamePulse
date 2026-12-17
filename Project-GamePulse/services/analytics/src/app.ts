import express from "express";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { errorHandler, notFound } from "./lib/errors.js";
import { logger } from "./lib/logger.js";
import { requestId } from "./middleware/request.js";
import { cors, rateLimit, securityHeaders } from "./middleware/security.js";
import { analyticsRouter } from "./routes/analytics.routes.js";

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(requestId);
app.use(pinoHttp({ logger, genReqId: (req) => (req as express.Request).id }));
app.use(securityHeaders);
app.use(cors(env.CORS_ORIGIN));
app.use(rateLimit(env.RATE_LIMIT_MAX));
app.use(analyticsRouter);
app.use(notFound);
app.use(errorHandler);
