import { useState } from "react"
import { useNavigate } from "react-router-dom"

function Hero() {
    const [meetingId, setMeetingId] = useState("")
    const [showJoin, setShowJoin] = useState(false)
    const navigate = useNavigate()

    return (
        <section className="px-6 md:px-16 pt-8 pb-16 md:pt-12 md:pb-20 grid md:grid-cols-2 gap-12 items-center">
            <div>
                <p className="text-violet-400 font-semibold mb-4">CONNECT • COMMUNICATE • COLLABORATE</p>
                <h2 className="text-4xl md:text-6xl font-bold leading-tight">Video Meetings
                    <span className="text-violet-400">{" "}Made Simple.</span>
                </h2>
                <p className="text-slate-400 mt-6 text-lg leading-relaxed">Connect with friends, colleagues and teams through high-quality video meetings.</p>
                <div className="flex flex-wrap gap-4 mt-8">
                    {showJoin && (
                        <div className="mt-6 flex flex-wrap gap-3">
                            <input type="text" 
                                placeholder="Enter Meeting ID" 
                                value={meetingId} 
                                onChange={(e) => setMeetingId(e.target.value)}
                                className="px-4 py-3 rounded-lg bg-slate-800 border border-slate-600 outline-none"
                            />
                            <button onClick={() => {
                                if(!meetingId.trim()) {
                                    alert("Please enter a Meeting ID")
                                } else {
                                    navigate(`/meeting/${meetingId.trim()}`)
                                }
                            }} className="bg-green-600 px-6 py-3 rounded-lg fond-semibold">Join Now</button>
                        </div>
                    )}
                    <button onClick={() => {
                        const id = Math.random().toString(36).substring(2, 10)
                        navigate(`/meeting/${id}`, {state: { isHost: true }}) 
                    }} className="bg-violet-600 px-6 py-3 rounded-lg font-semibold">Start Meeting</button>
                    <button onClick={() => setShowJoin(!showJoin)} 
                    className="border border-slate-600 px-6 py-3 rounded-lg font-semibold">Join Meeting</button>
                </div>
            </div>
            <div className="bg-slate-900 border border-slate-700 rounded-2xl p-8">
                <h3 className="font-semibold mb-5">Team Meeting Preview</h3>
                <div className="grid grid-cols-2 gap-4">
                    <div className="bg-violet-900 h-36 rounded-xl flex items-center justify-center text-5xl">👩🏻</div>
                    <div className="bg-blue-900 h-36 rounded-xl flex items-center justify-center text-5xl">👨🏽</div>
                    <div className="bg-indigo-900 h-36 rounded-xl flex items-center justify-center text-5xl">👩🏽</div>
                    <div className="bg-slate-800 h-36 rounded-xl flex items-center justify-center text-5xl">👨🏻</div>
                </div>
            </div>
        </section>
    )
}

export default Hero