const express = require("express");
require("dotenv").config();
const cors = require("cors");
const dns = require("dns");
const http = require("http");
const connectDB = require("./config/db.js");
const userRoutes = require("./routes/userRoutes.js");
const meetingRoutes = require("./routes/meetingRoutes.js");
const connectToSocket = require("./controllers/socketManager");
const app = express();
dns.setServers(["8.8.8.8", "8.8.4.4"]);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({extended:true}));
// Create HTTP server
const server = http.createServer(app);
// Connect Socket.IO
const io = connectToSocket(server);
// Connect database
connectDB();

// API routes
app.use("/api/users", userRoutes);
app.use("/api/meetings", meetingRoutes);

app.get("/home", (req, res) => {
    res.send("Welcome to ConnectMeet!");
});
// Start HTTP server
const port = process.env.PORT || 8080;
server.listen(port, () => {
    console.log(`Server is listening on port ${port}`);
});