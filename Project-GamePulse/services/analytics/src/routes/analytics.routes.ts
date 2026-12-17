import { Router } from "express";
import * as c from "../controllers/analytics.controller.js";

// Express 5: lỗi từ handler async tự chuyển tới errorHandler.
export const analyticsRouter = Router();

analyticsRouter.get("/health", c.health);
analyticsRouter.get("/overview", c.overview);
analyticsRouter.get("/genres/trends", c.genreTrends);
analyticsRouter.get("/prices/distribution", c.priceDistribution);
analyticsRouter.get("/discounts/top", c.topDiscounts);
analyticsRouter.get("/platforms", c.platforms);
analyticsRouter.get("/sources/status", c.sourcesStatus);
