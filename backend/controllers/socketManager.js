const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("../models/user.js");
const Meeting = require("../models/meeting.js");

let messages = {}
let meetingHosts = {}
let hostDisconnectTimers = {}
let meetingHostUsers = {}
let disconnectedHosts = {}
let endedMeetings = {}

const connectToSocket = (server) => {
    const io = new Server(server, {
        cors: {
            origin: "*",
            methods: ["GET", "POST"],
        }
    });
    io.use(async (socket,next) => {
        try {
            const token = socket.handshake.auth?.token;
            if(!token) {
                return next(new Error("Authentication required"));
            }
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await User.findById(decoded.id).select("_id name username");
            if(!user) {
                return next(new Error("User not found"));
            }
            socket.data.user = user;
            next()

        } catch(error) {
            next(new Error("Invalid or expired token"));
        }
    })
    io.on("connection", (socket) => {
        console.log("User connected:", socket.id)
        // Join meeting room
        socket.on("join-call", async (meetingId) => {
            try {
                if(!meetingId) return
                if(endedMeetings[meetingId]) {
                    console.log("Meeting has already ended:", meetingId);
                    socket.emit("meeting-unavailable", "This meeting has ended. Please create a new meeting.")
                }
                // Get participants already in the meeting
                const existingParticipants = Array.from(
                    io.sockets.adapter.rooms.get(meetingId) || []
                ).map((socketId) => {
                    const participantSocket = io.sockets.sockets.get(socketId);
                    return {
                        socketId,
                        name: participantSocket?.data.user?.name || "Participant",
                        isMuted: participantSocket?.data.mediaStatus?.isMuted ?? false,
                        cameraOn: participantSocket?.data.mediaStatus?.cameraOn ?? true,
                        isHost: participantSocket?.data.isHost ?? false
                    }
                });
                console.log("EXISTING PARTICIPANTS:", existingParticipants);
                const userId = socket.data.user._id.toString()
                // Block new participants while the host is disconnected
                if(disconnectedHosts[meetingId] && meetingHostUsers[meetingId] !== userId) {
                    console.log("Meeting unavailable: Host is disconnected")
                    socket.emit("meeting-unavailable", "The host is temporarily disconnected. Please try again shortly.")
                    return
                }
                // Assign the first participant as host
                if(!meetingHosts[meetingId]) {
                    meetingHostUsers[meetingId] = userId
                    meetingHosts[meetingId] = socket.id
                }
                console.log("RECONNECT CHECK:", {
                    userId,
                    savedHostUserId: meetingHostUsers[meetingId],
                    savedHostSocketId: meetingHosts[meetingId],
                    newSocketId: socket.id
                })
                // Check whether this user is the original/current host
                if(meetingHostUsers[meetingId] === userId) {
                    // Cancel the pending disconnection timer
                    if(hostDisconnectTimers[meetingId]) {
                        clearTimeout(hostDisconnectTimers[meetingId])
                        delete hostDisconnectTimers[meetingId]
                        console.log("Host reconnected. Timer cancelled:", meetingId)
                    }
                    delete disconnectedHosts[meetingId];
                    // Update host socket ID after reconnection
                    meetingHosts[meetingId] = socket.id
                    socket.data.isHost = true
                    io.to(meetingId).emit("host-changed", socket.id)
                } else {
                    socket.data.isHost = false
                }
                socket.emit("host-status", {isHost: socket.data.isHost})
                console.log("HOST STATUS SENT:", socket.data.isHost)
                console.log("HOST USER ID:", socket.data.user._id.toString())
                // Join the meeting room
                socket.join(meetingId)
                socket.data.meetingId = meetingId
                console.log("ROOM MEMBERS AFTER JOIN:", Array.from(io.sockets.adapter.rooms.get(meetingId) || []));
                // Send existing participants to the newly joined user
                socket.emit("current-participants", existingParticipants);

                const meetingRecord = await Meeting.create({
                    user_id: socket.data.user._id.toString(),
                    meetingCode: meetingId,
                    joinedAt: new Date(),
                    status: "joined"
                });
                socket.data.meetingRecordId = meetingRecord._id;
                socket.data.joinedAt = meetingRecord.joinedAt;
                console.log("Meeting saved:", meetingRecord);
                
                // Notify participants
                socket.to(meetingId).emit("participant-joined", {
                    socketId: socket.id,
                    name: socket.data.user.name || "Participant",
                    isMuted: socket.data.mediaStatus?.isMuted ?? false,
                    cameraOn: socket.data.mediaStatus?.cameraOn ?? true,
                    isHost: socket.data.isHost
                });
                //Send previous chat messages
                if(messages[meetingId]) {
                    messages[meetingId].forEach((msg) => {
                        socket.emit("chat-message", msg.data, msg.sender, msg.socketId);
                    });
                }
                console.log(`User ${socket.id} joined meeting ${meetingId}`);
            
            } catch(error) {
                console.error("Meeting join error:", error);
                socket.emit("meeting-error", "Unable to save meeting history.")
            }
        });
        socket.on("transfer-host", ({meetingId, newHostSocketId}) => {
            const currentHost = meetingHosts[meetingId]
            // Only the current host can transfer 
            if (currentHost !== socket.id) return
            // Check participant belongs to this meeting
            const room = io.sockets.adapter.rooms.get(meetingId)
            if(!room || !room.has(newHostSocketId)) return
            const newHost = io.sockets.sockets.get(newHostSocketId)
            const oldHost = io.sockets.sockets.get(socket.id)
            if(!newHost || !newHost.data.user) return
            // Update host identity
            meetingHosts[meetingId] = newHostSocketId
            meetingHostUsers[meetingId] = newHost.data.user._id.toString()
            newHost.data.isHost = true
            if(oldHost) oldHost.data.isHost = false
            // Cancel any previous host disconnect timer
            if (hostDisconnectTimers[meetingId]) {
                clearTimeout(hostDisconnectTimers[meetingId])
                delete hostDisconnectTimers[meetingId]
            }
            io.to(meetingId).emit("host-changed", newHostSocketId)
            socket.emit("host-transfer-success")
        })

        // WebRTC signalling
        socket.on("signal", (toId, message) => {
            io.to(toId).emit("signal", socket.id, message);
        })
        // Chat messages
        socket.on("chat-message", (data) => {
            const meetingId = socket.data.meetingId
            if(!meetingId || !data?.trim()) return

            const newMessage = {data: data.trim(), sender: socket.data.user.name, socketId: socket.id}
            if(!messages[meetingId]) {
                messages[meetingId] = []
            }
            messages[meetingId].push(newMessage)
            // Send message to everyone in the meeting
            io.to(meetingId).emit("chat-message", newMessage.data, newMessage.sender, newMessage.socketId)
            console.log("Message:", newMessage)
        })
        socket.on("media-status", (status) => {
            const meetingId = socket.data.meetingId
            if(!meetingId) return
            const mediaStatus = {}
            socket.data.mediaStatus = {...socket.data.mediaStatus, ...status}
            if(typeof status.isMuted === "boolean") {
                mediaStatus.isMuted = status.isMuted
            }
            if(typeof status.cameraOn === "boolean") {
                mediaStatus.cameraOn = status.cameraOn
            }
            socket.to(meetingId).emit("media-status", {socketId: socket.id, ...mediaStatus})
            console.log("Media status updated:", socket.id, mediaStatus)
        })
        socket.on("end-meeting", ({meetingId}) => {
            // Only the current host can end the meeting
            if(meetingHosts[meetingId] !== socket.id) {
                console.log("Not authorized to end meeting")
                return
            }
            // Notify everyone in the meeting
            console.log("Ending meeting...")
            endedMeetings[meetingId] = true
            io.to(meetingId).emit("meeting-ended")
            // Remove the host record
            delete meetingHosts[meetingId]
            delete meetingHostUsers[meetingId]
            delete disconnectedHosts[meetingId];
            // Clear pending disconnect timer
            if (hostDisconnectTimers[meetingId]) {
                clearTimeout(hostDisconnectTimers[meetingId])
                delete hostDisconnectTimers[meetingId]
            }
        })
        // User disconnects
        socket.on("disconnect", async () => {
            try {
                const meetingId = socket.data.meetingId;
                if(meetingId) {
                    const leftAt = new Date();
                    // Check host disconnection FIRST
                    if(meetingHosts[meetingId] === socket.id) {
                        disconnectedHosts[meetingId] = true
                        hostDisconnectTimers[meetingId] = setTimeout(() => {
                            if(meetingHosts[meetingId] === socket.id) {
                                endedMeetings[meetingId] = true;
                                io.to(meetingId).emit("meeting-ended")
                                delete meetingHosts[meetingId]
                                delete meetingHostUsers[meetingId]
                                delete disconnectedHosts[meetingId];
                            }
                            delete hostDisconnectTimers[meetingId];
                        }, 2 * 60 * 1000);
                    }
                    // Update meeting history AFTER marking host disconnected
                    if(socket.data.meetingRecordId && socket.data.joinedAt) {
                        const durationSeconds = Math.floor((leftAt - socket.data.joinedAt) / 1000);
                        await Meeting.findByIdAndUpdate(
                            socket.data.meetingRecordId,
                            {
                                leftAt,
                                durationSeconds,
                                status: "left"
                            }
                        );
                    }
                    socket.to(meetingId).emit("user-left", socket.id)
                    socket.to(meetingId).emit("participant-left", socket.id);
                }
            } catch(error) {
                console.error("Meeting history update error:", error);
            }
        });
    })
    return io;
}

module.exports = connectToSocket;