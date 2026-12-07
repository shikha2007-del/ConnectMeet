import { io } from "socket.io-client"

const SOCKET_SERVER_URL = import.meta.env.VITE_API_URL

const socket = io(SOCKET_SERVER_URL, {
    autoConnect: false,
    auth: (callback) => {
        callback({
            token: localStorage.getItem("token")
        })
    }
})

export default socket