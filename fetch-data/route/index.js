const { Router } = require("express");
const { apiKeyAuth, validate, rateLimiter } = require("../middleware");
const dataSchema = require("../schema");
const controller = require("../controller");

const router = Router();

router.use(rateLimiter);

router.use(apiKeyAuth);

router.post("/fetch", validate(dataSchema.fetch), controller.fetchData);

module.exports = router;
