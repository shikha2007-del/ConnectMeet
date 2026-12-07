const Meeting = require("../models/meeting.js");

const getMeetingHistory = async (req,res) => {
    try {
        const meetings = await Meeting.find({
            user_id: req.userId
        }).sort({ joinedAt: -1 });

        return res.status(200).json({
            message: "Meeting history fetched successfully",
            totalMeetings: meetings.length,
            meetings
        });

    } catch(error) {
        console.log("Meeting history error:", error);

        return res.status(500).json({
            message: "Failed to fetch meeting history"
        });
    }
};

module.exports = { getMeetingHistory };