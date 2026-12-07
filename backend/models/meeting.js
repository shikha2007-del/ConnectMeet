const mongoose = require("mongoose");

const meetingSchema = new mongoose.Schema(
    {
        user_id: {
            type: String,
            required: true
        },
        meetingCode: {
            type: String,
            required: true
        },
        date: {
            type: Date,
            default: Date.now,
            required: true
        },
        joinedAt: {
            type: Date,
            default: Date.now
        },
        leftAt: {
            type: Date,
            default: null
        },
        durationSeconds: {
            type: Number,
            default: 0
        },
        status: {
            type: String,
            enum: ["joined", "left"],
            default: "joined"
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("Meeting", meetingSchema);