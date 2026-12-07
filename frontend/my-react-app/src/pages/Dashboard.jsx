import { useState, useEffect } from "react"
import { useNavigate } from "react-router-dom"

function Dashboard() {
    const navigate = useNavigate()
    const user = JSON.parse(localStorage.getItem("user") || "null")
    const [meetingId, setMeetingId] = useState("")
    const [meetings, setMeetings] = useState([])
    const [loading, setLoading] = useState(true)
    const [historyError, setHistoryError] = useState("")
    const createMeeting = () => {
        const id = Math.random().toString(36).substring(2,10)
        navigate(`/meeting/${id}`)
    }
    const joinMeeting = () => {
        if(!meetingId.trim()) {
            alert("Please enter aa meeting ID")
            return
        }
        navigate(`/meeting/${meetingId.trim()}`)
    }
    useEffect(() => {
        const fetchMeetingHistory = async () => {
            try {
                const token = localStorage.getItem("token")
                const response = await fetch(`${import.meta.env.VITE_API_URL}/api/meetings/history`, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                })
                const data = await response.json()
                if(!response.ok) {
                    throw new Error(data.message || "Failed to fetch meetings history") 
                }
                setMeetings(data.meetings || [])

            } catch(error) {
                console.error("Meeting history error:", error)
                setHistoryError(error.message)

            } finally {
                setLoading(false)
            }
        }
        fetchMeetingHistory()
    }, [])
    return (
        <div className="min-h-screen bg-slate-950 text-white px-4 py-8 sm:px-6 lg:px-10">
            <div className="max-w-375 mx-auto">
                <h1 className="text-3xl lg:text-4xl font-bold mb-3 tracking-tight">Welcome, <span className="text-violet-400">{user?.name || "User"}!</span></h1>
                <p className="text-slate-400 mb-10">Ready to connect with your team?</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {/* Create Meeting */}
                    <div className="bg-linear-to-br from-slate-900 via-slate-900 to-violet-950/40 border border-white/10 p-8 lg:p-10 rounded-2xl shadow-lg shadow-black/20 min-h-55 flex flex-col justify-center">
                        <h2 className="text-2xl font-semibold mb-3">Create a Meeting</h2>
                        <p className="text-slate-400 mb-6">Start a new video meeting instantly.</p>
                        <button onClick={createMeeting} className="w-full bg-violet-600 hover:bg-violet-500 px-6 py-3 rounded-lg font-medium transition-all duration-300">Start Meeting</button>
                    </div>
                    {/* Join Meeting */}
                    <div className="bg-linear-to-br from-slate-900 via-slate-900 to-violet-950/40 border border-white/10 p-8 lg:p-10 rounded-2xl shadow-lg shadow-black/20 min-h-55 flex flex-col justify-center hover:border-violet-500/40 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-violet-950/20">
                        <h2 className="text-2xl font-semibold mb-3">Join a Meeting</h2>
                        <p className="text-slate-400 mb-6">Enter a meeting ID to join.</p>
                        <input type="text" placeholder="Enter Meeting ID" value={meetingId} onChange={(e) => setMeetingId(e.target.value)} className="w-full bg-slate-800/80 border border-white/10 p-3.5 rounded-lg mb-4 outline-none transition-all duration-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 placeholder:text-slate-500" />
                        <button onClick={joinMeeting} className="w-full bg-green-600 hover:bg-green-500 px-6 py-3 rounded-lg font-medium transition-all duration-300 hover:shadow-lg hover:shadow-green-900/30">Join Meeting</button>
                    </div>
                </div>
                {/* Meeting History */}
                <div className="mt-12">
                    <h2 className="text-2xl lg:text-3xl font-bold mb-2 tracking-tight">Meeting History</h2>
                    <p className="text-sm text-slate-400 mb-6">View and rejoin your previous meetings.</p>
                    {loading ? (
                        <p className="text-slate-400">Loading meeting history...</p>
                    ) : historyError ? (
                        <p className="text-red-400">{historyError}</p>
                    ) : meetings.length === 0 ? (
                        <p className="text-slate-400">No meeting history found.</p> 
                    ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {meetings.map((meeting) => (
                                <div key={meeting._id} className="bg-linear-to-br from-slate-900 to-slate-900/80 border border-white/10 hover:border-violet-500/40 p-6 rounded-2xl flex flex-col md:flex-row md:items-center md:justify-between gap-4 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-violet-950/20">
                                    <div>
                                        <h3 className="font-semibold text-lg text-white mb-1">Meeting: <span className="text-violet-300">{meeting.meetingCode}</span></h3>
                                        <p className="text-slate-400 text-sm">{new Date(meeting.joinedAt).toLocaleString()}</p>
                                    </div>
                                    <div className="flex flex-col md:items-end gap-3">
                                        <div className="text-sm text-slate-400 space-y-2">
                                            <p><span className="text-slate-500">Duration:</span>{" "} <span className="text-slate-200 font-medium">{Math.floor(meeting.durationSeconds / 60)} min{" "}{meeting.durationSeconds % 60} sec</span></p>
                                            <p><span className="text-slate-500">Status:</span>{" "} <span className="text-emerald-400 font-medium capitalize">{meeting.status}</span></p>
                                        </div>
                                        <button onClick={() => navigate(`/meeting/${meeting.meetingCode}`)} className="w-full md:w-auto bg-violet-600 hover:bg-violet-500 px-5 py-2.5 rounded-lg text-white font-medium transition-all duration-300 hover:shadow-lg hover:shadow-violet-900/30">Rejoin Meeting</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

export default Dashboard