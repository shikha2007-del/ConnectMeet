const express = require("express");

const middleware = require("../middleware/authMiddleware");

const router = express.Router();

const { getMeetingHistory } = require("../controllers/meetingController");

router.get("/history", middleware, getMeetingHistory);

module.exports = router;