import { useState, useEffect, useRef } from "react"
import socket from "../socket/socket"

function ChatPanel() {
    const [message, setMessage] = useState("")
    const [messages, setMessages] = useState([])
    const messagesEndRef = useRef(null)
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({
            behavior: "smooth"
        })
    }, [messages])
    useEffect(() => {
        const handleChatMessage = (data, sender, socketId) => {
            const newMessage = {
                id: Date.now() + Math.random(),
                text: data,
                sender,
                socketId,
                time: new Date().toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit"
                })
            }
            setMessages((prev) => [...prev, newMessage])
        }
        socket.on("chat-message", handleChatMessage)
        return () => {
            socket.off("chat-message", handleChatMessage)
        }
    }, [])
    const sendMessage = (e) => {
        e.preventDefault()
        if(!message.trim()) return
        socket.emit("chat-message", message.trim())
        setMessage("")
    }
    return (
        <div className="bg-slate-800 rounded-xl p-4 flex flex-col h-80 sm:h-96 lg:h-112.5">
            <h2 className="text-xl font-bold text-white mb-4">Meeting Chat</h2>
            {/* Messages */}
            <div className="flex-1 overflow-y-auto space-y-3 mb-4">
                {messages.length === 0 && (
                    <p className="text-slate-400 text-center mt-10">No messages yet. Start the conversation!</p>
                )}
                {messages.map((msg) => (
                    <div key={msg.id} className="bg-slate-700 rounded-lg p-3">
                        <div className="flex justify-between mb-1">
                            <span className={`font-semibold ${msg.socketId === socket.id ? "text-green-400" : "text-blue-400"}`}>{msg.socketId === socket.id ? "You" : msg.sender}</span>
                            <span className="text-slate-400 text-xs">{msg.time}</span>
                        </div>
                        <p className="text-white wrap-break-word">{msg.text}</p>
                    </div>
                ))}
                <div ref={messagesEndRef}></div>
            </div>
            {/* Message Input */}
            <form onSubmit={sendMessage} className="flex gap-2">
                <input type="text" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Type a message..." className="flex-1 min-w-0 bg-slate-700 text-white rounded-lg px-3 py-2 outline-none" />
                <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg">Send</button>
            </form>
        </div>
    )
}

export default ChatPanel
