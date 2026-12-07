const User = require("../models/user.js");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const userRegistration = async (req, res) => {
    try {
        const { name, username, password } = req.body;
        if(!name || !username || !password){
            return res.status(400).json({
                message: "Name, username and password is required!"
            });
        }
        const existingUser = await User.findOne({ username });
        if(existingUser) {
            return res.status(409).json({
                message: "User already exists"
            });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await User.create({
            name: name,
            username: username,
            password: hashedPassword
        })
        return res.status(201).json({
            message: "User registered successfully!",
            newUser: {
                id: newUser._id,
                name: newUser.name,
                username: newUser.username
            }
        })
    } catch(error) {
        return res.status(500).json({
            message: "User failed to register",
            error: error.message
        });
    }
};

const userLogin = async (req,res) => {
    try {
        const { username, password } = req.body;

        if(!username || !password){
            return res.status(400).json({
                message: "Username and password is required!"
            });
        }
        const user = await User.findOne({ username });
        if(!user) {
            return res.status(409).json({
                message: "Invalid username or password!"
            });
        }
        const isPasswordCorrect = await bcrypt.compare(password, user.password);
        if(!isPasswordCorrect) {
            return res.status(404).json({
                message: "Invalid username or password!"
            });
        }
        const token = jwt.sign({ id:user._id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "3d" });

        return res.status(200).json({
                message: "Login successfully!",
                token: token,
                user: {
                    id: user._id,
                    name: user.name,
                    username: user.username
                }
            });
        
    } catch(error) {
        return res.status(500).json({
            message: "User failed to login",
            error: error.message
        });
    }
}

module.exports = { userRegistration, userLogin };