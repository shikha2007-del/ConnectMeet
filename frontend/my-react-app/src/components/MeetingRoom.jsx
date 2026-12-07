import { useState, useEffect, useRef } from "react"
import { useParams, useNavigate, useLocation } from "react-router-dom"
import ChatPanel from "./ChatPanel"
import socket from "../socket/socket"

function MeetingRoom() {
    const { meetingId } = useParams()
    const location = useLocation()
    const navigate = useNavigate()
    const videoRef = useRef(null)
    const screenVideoRef = useRef(null)
    const peerConnections = useRef({})
    const remoteVideoRefs = useRef({})
    const localStreamRef = useRef(null)
    const pendingIceCandidates = useRef({})
    const remoteScreenVideoRefs = useRef({})
    const screenStreamIds = useRef({})
    const screenTrackSenders = useRef({})
    const audioAnalyserRefs = useRef({})
    const speakingParticipantsRef = useRef([])
    const [localStream, setLocalStream] = useState(null)
    const [screenStream, setScreenStream] = useState(null)
    const [isMuted, setIsMuted] = useState(false)
    const [cameraOn, setCameraOn] = useState(true)
    const [error, setError] = useState("")
    const [copied, setCopied] = useState(false)
    const [loading, setLoading] = useState(true)
    const [retryCount, setRetryCount] = useState(0)
    const [participants, setParticipants] = useState([])
    const [remoteStreams, setRemoteStreams] = useState([])
    const [participantsToCall, setParticipantsToCall] = useState([])
    const [remoteScreenStreams, setRemoteScreenStreams] = useState([])
    const [speakingParticipants, setSpeakingParticipants] = useState([])
    const [isHost, setIsHost] = useState(false)
    const [showLeaveDialog, setShowLeaveDialog] = useState(false)
    const [selectedHost, setSelectedHost] = useState("")
    // Request camera and microphone permission
    useEffect(() => {
        let active = true
        let mediaStream = null
        async function startMedia() {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: true
                })
                if(!active) {
                    stream.getTracks().forEach(track => track.stop())
                    return
                }
                mediaStream = stream
                localStreamRef.current = stream
                detectSpeaking(stream, "self")
                setLocalStream(stream)
                setLoading(false)
            
            } catch(error) {
                console.error("Media error:", error)
                if(active) {
                    setError("Unable to access camera or microphone. Please cleck brower permissions.")
                    setLoading(false)
                }
            }
        }
        startMedia()
        return () => {
            active = false
            if(mediaStream) {
                mediaStream.getTracks().forEach(track => track.stop())
            }
        }
    }, [retryCount])
    // Display live camera video
    useEffect(() => {
        if(videoRef.current && localStream) {
            videoRef.current.srcObject = localStream
        }
    },[localStream])
    // Screen Sharing
    useEffect(() => {
        if(screenVideoRef.current && screenStream) {
            screenVideoRef.current.srcObject = screenStream
        }
    }, [screenStream])
    // Socket connection
    useEffect(() => {
        const handleConnect = () => {
            console.log("Connected to Socket.IO:", socket.id)
            socket.emit("join-call", meetingId)
            const user = JSON.parse(localStorage.getItem("user") || "null")
            setParticipants([
                {
                    socketId: socket.id,
                    name: user?.name || "You",
                    isSelf: true,
                    isMuted: false,
                    cameraOn: true
                }
            ])
        }
        const handleCurrentParticipants = (existingParticipants) => {
            console.log("FRONTEND RECEIVED:", existingParticipants)
            const user = JSON.parse(localStorage.getItem("user") || "null")
            setParticipants([
                {
                    socketId: socket.id,
                    name: user?.name || "You",
                    isSelf: true,
                    isMuted: false,
                    cameraOn: true
                },
                ...existingParticipants.map(participant => ({...participant, isSelf: false, isMuted: participant.isMuted ?? false, cameraOn: participant.cameraOn ?? true}))
            ])
            setParticipantsToCall(existingParticipants)
        }
        const handleHostStatus = (data) => {
            setIsHost(data.isHost)
        }
        const handleParticipantJoined = (participant) => {
            setParticipants(prev => prev.some(p => p.socketId === participant.socketId) ? prev : [...prev, {...participant, isSelf: false, isMuted: participant.isMuted ?? false, cameraOn: participant.cameraOn ?? true}])
            console.log("New participant joined:", participant)
        }
        const handleParticipantLeft = (socketId) => {
            // Close the WebRTC connection
            const peerConnection = peerConnections.current[socketId]
            if(peerConnection) {
                peerConnection.close()
                delete peerConnections.current[socketId]
            }
            // Remove pending ICE candidates
            delete pendingIceCandidates.current[socketId]
            // Remove remote video
            setRemoteStreams(prev => prev.filter(item => item.socketId !== socketId))
            // Remove participant from the list
            setParticipants(prev => prev.filter(p => p.socketId !== socketId))
            console.log("Participant left:", socketId)
        }
        const handleMediaStatus = ({socketId, isMuted, cameraOn}) => {
            setParticipants(prev => prev.map(participant => participant.socketId === socketId ? {
                ...participant,
                ...(typeof isMuted === "boolean" && { isMuted }),
                ...(typeof cameraOn === "boolean" && { cameraOn })
            } : participant))
        }
        const handleSignal = async (fromId, message) => {
            try {
                // Create or reuse connection with sender
                const peerConnection = createPeerConnection(fromId)
                if (message.type === "screen-share-start") {
                    screenStreamIds.current[fromId] = message.streamId
                    console.log("Remote screen sharing started:", fromId)
                    return
                }
                if (message.type === "screen-share-stop") {
                    delete screenStreamIds.current[fromId]
                    setRemoteScreenStreams(prev => prev.filter(item => item.socketId !== fromId))
                    console.log("Remote screen sharing stopped:", fromId)
                    return
                }
                // Handle incoming offer
                if(message.type === "offer") {
                    await peerConnection.setRemoteDescription(
                        new RTCSessionDescription(message.offer)
                    )
                    // Add ICE candidates received earlier
                    await addPendingIceCandidates(fromId, peerConnection)
                    // Create answer
                    const answer = await peerConnection.createAnswer()
                    await peerConnection.setLocalDescription(answer)
                    // Send answer back to sender
                    socket.emit("signal", fromId, { type: "answer", answer: peerConnection.localDescription })
                } 
                // Handle incoming answer
                else if(message.type === "answer"){
                    await peerConnection.setRemoteDescription(
                        new RTCSessionDescription(message.answer)
                    )
                    await addPendingIceCandidates(fromId, peerConnection)
                } 
                // Handle incoming ICE candidate
                else if (message.type === "ice-candidate") {
                    const candidate = new RTCIceCandidate(message.candidate)
                    if(peerConnection.remoteDescription) {
                        await peerConnection.addIceCandidate(candidate)
                    } else {
                        if(!pendingIceCandidates.current[fromId]) {
                            pendingIceCandidates.current[fromId] = []
                        }
                        pendingIceCandidates.current[fromId].push(message.candidate)
                    }
                }
            } catch(error) {
                console.error("WebRTC signaling error:", error)
            }
        }
        const handleHostTransferSuccess = () => {
            setShowLeaveDialog(false)
            navigate("/")
        }
        const handleHostChanged = (newHostSocketId) => {
            setIsHost(socket.id === newHostSocketId)
            setParticipants(prev =>
                prev.map(participant => ({
                    ...participant,
                    isHost: participant.socketId === newHostSocketId
                }))
            )
        }
        const handleMeetingEnded = () => {
            setShowLeaveDialog(false)
            navigate("/")
        }
        const handleMeetingUnavailable = (message) => {
            setError(message)
            setLoading(false)
        }
        socket.on("connect", handleConnect)
        socket.on("current-participants", handleCurrentParticipants)
        socket.on("participant-joined", handleParticipantJoined)
        socket.on("host-status", handleHostStatus)
        socket.on("participant-left", handleParticipantLeft)
        socket.on("signal", handleSignal)
        socket.on("media-status", handleMediaStatus)
        socket.on("host-transfer-success", handleHostTransferSuccess)
        socket.on("host-changed", handleHostChanged)
        socket.on("meeting-ended", handleMeetingEnded)
        socket.on("meeting-unavailable", handleMeetingUnavailable)
        socket.connect()
        return () => {
            socket.off("connect", handleConnect)
            socket.off("current-participants", handleCurrentParticipants)
            socket.off("participant-joined", handleParticipantJoined)
            socket.off("host-status", handleHostStatus)
            socket.off("participant-left", handleParticipantLeft)
            socket.off("signal", handleSignal)
            socket.off("media-status", handleMediaStatus)
            socket.off("host-transfer-success", handleHostTransferSuccess)
            socket.off("host-changed", handleHostChanged)
            socket.off("meeting-ended", handleMeetingEnded)
            socket.off("meeting-unavailable", handleMeetingUnavailable)
            socket.disconnect()
        }
    }, [meetingId])
    useEffect(() => {
        console.log("WEBRTC DEBUG:", {localStream: !!localStream, socketConnected: socket.connected, participantsToCall})
        if(!localStream || !socket.connected || participantsToCall.length === 0) {
            return
        } 
        console.log("STARTING WEBRTC OFFERS:", participantsToCall)
        const sendOffers = async () => {
            for(const participant of participantsToCall) {
                try {
                    const peerConnection = createPeerConnection(
                        participant.socketId
                    )
                    console.log("CREATING OFFER FOR:", participant.socketId)
                    const offer = await peerConnection.createOffer()
                    await peerConnection.setLocalDescription(offer)
                    socket.emit("signal", participant.socketId, {
                        type: "offer",
                        offer: peerConnection.localDescription
                    })
                    console.log("Offer sent to:", participant.socketId)

                } catch(error) {
                    console.error("ERROR CREATING OFFER:", error)
                }
            }
            setParticipantsToCall([])
        }
        sendOffers()
    }, [localStream, participantsToCall])
    useEffect(() => {
        return () => {
            // Close all peer connections
            Object.values(peerConnections.current).forEach(peerConnection => {peerConnection.close()})
            // Clear peer connection references
            peerConnections.current = {}
            // Clear pending ICE candidates
            pendingIceCandidates.current = {}
        }
    }, [])
    // speaking-detection
    useEffect(() => {
        const interval = setInterval(() => {
            const speaking = []
            Object.entries(audioAnalyserRefs.current).forEach(([participantId, audioData]) => {
                const { analyser, dataArray } = audioData
                analyser.getByteTimeDomainData(dataArray)
                let sum = 0
                for(let i=0; i<dataArray.length; i++) {
                    const normalized = (dataArray[i] - 128) / 128
                    sum += normalized * normalized
                }
                const volume = Math.sqrt(sum / dataArray.length)
                const isSpeaking = speakingParticipantsRef.current.includes(participantId)
                if(isSpeaking ? volume > 0.025 : volume > 0.045) {
                    speaking.push(participantId)
                }
            })
            speakingParticipantsRef.current = speaking
            setSpeakingParticipants(prev => {
                const hasChanged = prev.length !== speaking.length || !prev.every(id => speaking.includes(id))
                return hasChanged ? speaking : prev
            })
        }, 100)
        return () => clearInterval(interval)
    }, [])
    // Create WebRTC connection with another participant
    const createPeerConnection = (remoteSocketId) => {
        // Reuse existing connection if available
        if(peerConnections.current[remoteSocketId]) {
            return peerConnections.current[remoteSocketId]
        }
        const peerConnection = new RTCPeerConnection({
            iceServers: [
                { urls: "stun:stun.l.google.com:19302" }
            ]
        })
        // Add local camera and microphone tracks
        const localStream = localStreamRef.current
        if(localStream) {
            localStream.getTracks().forEach(track => {
                peerConnection.addTrack(track, localStream)
            })
        }
        //Receive remote audio and video
        peerConnection.ontrack = (event) => {
            const remoteStream = event.streams[0]
            if (!remoteStream) return
            if(remoteStream.getAudioTracks().length > 0 && !audioAnalyserRefs.current[remoteSocketId]) {
                detectSpeaking(remoteStream, remoteSocketId)
            }
            const screenStreamId = screenStreamIds.current[remoteSocketId]
            // Screen-sharing stream
            if(remoteStream.id === screenStreamId) {
                setRemoteScreenStreams(prev => {const exists = prev.some(item => item.socketId === remoteSocketId)
                    if(exists) {
                        return prev.map(item => item.socketId === remoteSocketId ? { ...item, stream: remoteStream } : item)
                    }
                    return [...prev, { socketId: remoteSocketId, stream: remoteStream }]
                })
                return
            }
            // Camera and microphone stream
            setRemoteStreams(prev => {const exists = prev.some(item => item.socketId === remoteSocketId)
                if(exists) {
                    return prev.map(item => item.socketId === remoteSocketId ? { ...item, stream: remoteStream } : item)
                }
                return [...prev, {socketId: remoteSocketId, stream: remoteStream}]
            })
        }
        // Send ICE candidates to the remote participant
        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                socket.emit("signal", remoteSocketId, {
                    type: "ice-candidate",
                    candidate: event.candidate
                })
            }
        }
        peerConnections.current[remoteSocketId] = peerConnection
        return peerConnection
    }
    const addPendingIceCandidates = async (remoteSocketId, peerConnection) => {
        const candidates = pendingIceCandidates.current[remoteSocketId] || []
        for(const candidate of candidates) {
            try {
                await peerConnection.addIceCandidate(
                    new RTCIceCandidate(candidate)
                )
            } catch(error) {
                console.log("ICE candidate error:", error)
            }
        }
        delete pendingIceCandidates.current[remoteSocketId]
    }
    // Mute and Unmute microphone
    const toggleMute = () => {
        if(!localStream) return
        console.log("Audio tracks:", localStream?.getAudioTracks())
        const nextMuted = !isMuted
        localStream.getAudioTracks().forEach(track => { track.enabled =! nextMuted })
        setIsMuted(nextMuted)
        setParticipants(prev => prev.map(participant => participant.isSelf ? { ...participant, isMuted: nextMuted } : participant))
        console.log("Sending media status:", nextMuted, socket.connected)
        socket.emit("media-status", {isMuted: nextMuted})
    }
    // Turn camera on and off
    const toggleCamera = () => {
        if(!localStream) return 
        const videoTrack = localStream.getVideoTracks()[0]
        if(videoTrack) {
            videoTrack.enabled = !cameraOn
            setCameraOn(!cameraOn)
            setParticipants(prev => prev.map(participant => participant.isSelf ? { ...participant, cameraOn: !cameraOn } : participant))
            console.log("Camera enabled:", videoTrack.enabled)
            console.log("Sending camera status:", !cameraOn, socket.connected)
            socket.emit("media-status", {cameraOn: !cameraOn})
        }
    }
    const leaveMeeting = () => {
        if(isHost) {
            setShowLeaveDialog(true)
        } else {
            navigate("/")
        }
    }
    const otherParticipants = participants.filter(
        participant => !participant.isSelf
    )
    // Start screen sharing
    const startScreenShare = async () => {
        try {
            const stream = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: false
            })
            const videoTrack = stream.getVideoTracks()[0]
            if(!videoTrack) {
                stream.getTracks().forEach(track => track.stop())
                throw new Error("No screen video track found")
            }
            setScreenStream(stream)
            // Send screen track to every connected participant
            for(const [remoteSocketId, peerConnection] of Object.entries(peerConnections.current)) {
                try {
                    const sender = peerConnection.addTrack(videoTrack, stream)
                    screenTrackSenders.current[remoteSocketId] = sender
                    // Send screen stream ID to the remote participant
                    socket.emit("signal", remoteSocketId, { type: "screen-share-start", streamId: stream.id })
                    // Create a new offer to share the screen
                    if (peerConnection.signalingState === "stable") {
                        const offer = await peerConnection.createOffer()
                        await peerConnection.setLocalDescription(offer)
                        socket.emit("signal", remoteSocketId, { type: "offer", offer: peerConnection.localDescription })
                        console.log("Screen sharing offer sent to:", remoteSocketId)
                    }
                } catch(error) {
                    console.error("Screen sharing negotiation error:", error)
                }
            }
            // Detect when user stops sharing from browser controls
            videoTrack.addEventListener("ended", () => {
                stopScreenShare()
            })
        } catch(error) {
            console.error("Screen sharing error:", error)
        }
    }
    // Stop screen sharing
    const stopScreenShare = () => {
        Object.entries(screenTrackSenders.current).forEach(([remoteSocketId, sender]) => {
            const peerConnection = peerConnections.current[remoteSocketId]
            if(peerConnection && sender) {
                socket.emit("signal", remoteSocketId, {type: "screen-share-stop"})
                peerConnection.removeTrack(sender)
            }
        })
        screenTrackSenders.current = {}
        if(screenStream) {
            screenStream.getTracks().forEach(track => track.stop())
        }
        setScreenStream(null)
    }
    const detectSpeaking = (stream, participantId) => {
        const audioContext = new AudioContext()
        const analyser = audioContext.createAnalyser()
        analyser.fftSize = 512
        const source = audioContext.createMediaStreamSource(stream)
        source.connect(analyser)
        const dataArray = new Uint8Array(analyser.frequencyBinCount)
        audioAnalyserRefs.current[participantId] = {
            audioContext,
            analyser,
            dataArray
        }
    }
    const setRemoteVideoRef = (socketId, stream) => (element) => {
        if(element) {
            remoteVideoRefs.current[socketId] = element
            if(element.srcObject !== stream) {
                element.srcObject = stream
            }
        } else {
            delete remoteVideoRefs.current[socketId]
        }
    }
    const copyMeetingLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href)
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
        
        } catch(error) {
            console.log("Failed to copy meeting link:", error)
        }
    }
    // Show error screen when meeting is unavailable
    if(error) {
        return (
            <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
                <div className="bg-red-900/80 text-red-200 p-6 rounded-xl max-w-md w-full text-center">
                    <h2 className="text-xl font-bold mb-3">Meeting Unavailable</h2>
                    <p>{error}</p>
                    <button type="button" onClick={() => { navigate("/") }} className="mt-4 bg-red-600 hover:bg-red-700 text-white px-5 py-2 rounded-lg">Retry</button>
                </div>
            </div>
        )
    }
    return (
        <div className="min-h-screen bg-slate-950 text-white p-4 sm:p-6 lg:p-8">
            {/* Loading Screen */}
            {loading && (
                <div className="fixed inset-0 bg-slate-950 flex flex-col items-center justify-center z-50">
                    <div className="w-12 h-12 border-4 border-violet-500 border-t-transparent rounded-full animate-spin"></div>
                    <h2 className="text-xl font-semibold text-white mt-6">Connecting to ConnectMeet...</h2>
                    <p className="text-slate-400 mt-2">Preparing your camera and microphone</p>
                </div>
            )}
            <div className="flex justify-between items-center mb-8 flex-wrap gap-4 bg-slate-900/80 border border-white/10 rounded-2xl px-5 py-4 shadow-lg shadow-black/20">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">Connect<span className="text-violet-400">Meet</span></h1>
                <div className="flex items-center gap-3 flex-wrap">
                    <p className="text-slate-400 text-sm sm:text-base"> Meeting ID: <span className="text-violet-300 font-semibold tracking-wide">{meetingId}</span></p>
                    <button onClick={copyMeetingLink} className="bg-violet-600 hover:bg-violet-500 px-4 py-2.5 rounded-lg text-sm font-semibold shadow-lg shadow-violet-900/20 transition-all duration-300 hover:shadow-violet-800/40">{copied ? "✓ Copied!" : "🔗 Copy Link"}</button>
                </div>
            </div>
            {error && (
                <div className="bg-red-900/80 text-red-200 p-4 rounded-lg mb-6">
                    <p>{error}</p>
                    <button type="button" onClick={() => {
                        console.log("Retry button clicked")
                        setError("") 
                        setLoading(true) 
                        setRetryCount(prev => prev + 1)
                    }} className="mt-3 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg">Retry</button>
                </div>
            )}
            {copied && (
                <div className="fixed top-5 right-5 bg-green-600 text-white px-5 py-3 rounded-lg shadow-xl z-50">
                    ✓ Meeting link copied!
                </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                {/* Main video section */}
                <div className="lg:col-span-2">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
                        {/* Your live camera */}
                        <div className="bg-linear-to-br from-slate-800 to-slate-900 rounded-2xl aspect-4/3 sm:aspect-video overflow-hidden relative flex items-center justify-center ring-1 ring-white/10 shadow-2xl shadow-black/30">
                            {localStream && (
                                <video ref={videoRef} autoPlay playsInline muted className={`w-full h-full object-cover ${cameraOn ? "block" : "hidden"}`} />
                            )}
                            {!cameraOn && (
                                <p className="text-xl text-slate-300">📷 Camera Off</p>
                            )}
                            <span className="absolute bottom-3 left-3 bg-slate-950/80 backdrop-blur-sm border border-white/10 px-3 py-2 rounded-lg text-sm font-medium shadow-lg">{JSON.parse(localStorage.getItem("user"))?.name || "You"} (You)</span>
                        </div>
                        {/* Remote participants' videos */}
                        {remoteStreams.map((item) => (
                            <div key={item.socketId} className="bg-linear-to-br from-slate-800 to-slate-900 rounded-2xl aspect-4/3 sm:aspect-video overflow-hidden relative flex items-center justify-center ring-1 ring-white/10 shadow-2xl shadow-black/30">
                                <video ref={setRemoteVideoRef(item.socketId, item.stream)} autoPlay playsInline className="w-full h-full object-cover" />
                                <span className="absolute bottom-3 left-3 bg-slate-950/80 backdrop-blur-sm border border-white/10 text-white px-3 py-2 rounded-lg text-sm font-medium shadow-lg">{participants.find(p => p.socketId === item.socketId)?.name || "Participant"}</span>
                            </div>
                        ))}
                        {remoteScreenStreams.map((item) => (
                            <div key={`screen-${item.socketId}`} className="bg-linear-to-br from-slate-900 to-slate-950 rounded-2xl aspect-video overflow-hidden relative flex items-center justify-center ring-1 ring-white/10 shadow-2xl shadow-black/30">
                                <video ref={(element) => {
                                    if(element) {
                                        remoteScreenVideoRefs.current[item.socketId] = element
                                        element.srcObject = item.stream
                                    } else {
                                        delete remoteScreenVideoRefs.current[item.socketId]
                                    }
                                }} autoPlay playsInline className="w-full h-full object-contain" />
                                <span className="absolute bottom-3 left-3 bg-black/60 text-white px-3 py-1 rounded-lg text-sm">Screen shared by participant</span>
                            </div>
                        ))}
                        {/* Screen Share */}
                        {screenStream && (
                            <div className="bg-linear-to-br from-slate-900 to-slate-950 rounded-2xl aspect-video overflow-hidden relative ring-1 ring-white/10 shadow-2xl shadow-black/30">
                                <video ref={screenVideoRef} autoPlay playsInline muted className="w-full h-64 object-contain" />
                                <span className="absolute bottom-4 left-4 bg-black/60 px-3 py-2 rounded-lg">Your Shared Screen</span>
                            </div>
                        )}
                    </div>
                </div>
                {/* Sidebar */}
                <div className="lg:col-span-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-6">
                    {/* Chat */}
                    <div className="bg-slate-900/80 border border-white/10 rounded-2xl p-3 shadow-xl shadow-black/20 overflow-hidden">
                        <ChatPanel />
                    </div>
                    {/* Participant placeholder */}
                    <div className="bg-slate-900/80 border border-white/10 rounded-2xl p-5 shadow-xl shadow-black/20">
                        <div className="flex justify-between items-center mb-5">
                            <h2 className="text-xl font-bold tracking-tight text-white">Participants</h2>
                            <span className="bg-violet-500/15 border border-violet-500/30 text-violet-300 px-3 py-1.5 rounded-full text-xs font-semibold">{participants.length} Joined</span>
                        </div>
                        <div className="space-y-3">
                            {participants.map((participant) => (
                                <div key={participant.socketId} className="flex items-center gap-3 bg-slate-800/80 border border-white/5 hover:border-violet-500/30 p-3 rounded-xl transition-all duration-200">
                                    <div className="w-10 h-10 rounded-full bg-violet-600 flex items-center justify-center font-bold">{participant.name?.charAt(0).toUpperCase() || "P"}</div>
                                    <div>
                                        <p className="font-medium">{participant.name} {participant.isSelf && " (You)"} {(participant.isHost || (participant.isSelf && isHost)) && (<span className="text-violet-400 text-xs ml-2">Host</span>)}</p>
                                        <div className="flex gap-3 text-xs text-slate-300 mt-1">
                                            <span>{participant.isMuted ? "🔇 Muted" : "🎤 Mic On"}</span>
                                            <span>{participant.cameraOn ? "📷 Camera On" : "🚫 Camera Off"}</span>
                                        </div>
                                        <p className="text-sm text-slate-400">{participant.isSelf ? "You" : "Participant"}</p>
                                        <p className={`text-xs font-semibold mt-2 h-4 ${speakingParticipants.includes(participant.isSelf ? "self" : participant.socketId) ? "text-green-400" : "invisible"}`}>🟢 Speaking...</p>
                                    </div>
                                </div>
                            ))}
                        </div>  
                    </div> 
                </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 justify-center items-center gap-2 sm:gap-3 mt-8 bg-slate-900/90 border border-white/10 rounded-2xl p-3 sm:p-4 w-full sm:w-fit mx-auto shadow-2xl shadow-black/30 backdrop-blur-xl">
                <button type="button" onClick={toggleMute} disabled={!localStream} className={`w-full sm:w-36 h-14 px-2 py-0 flex items-center justify-center whitespace-nowrap text-sm rounded-lg font-semibold shadow-lg transition-all duration-200 hover:scale-105 hover:brightness-110 active:scale-95 ${isMuted ? "bg-red-600" : "bg-violet-600"}`}>{isMuted ? "🔇 Unmute" : "🎤 Mute"}</button>
                <button type="button" onClick={toggleCamera} disabled={!localStream} className={`w-full sm:w-36 h-14 px-2 py-0 flex items-center justify-center whitespace-nowrap text-sm rounded-lg font-semibold shadow-lg transition-all duration-200 hover:scale-105 hover:brightness-110 active:scale-95 ${cameraOn ? "bg-blue-600" : "bg-red-600"}`}>{cameraOn ? "📷 Camera On" : "📷 Camera Off"}</button>
                <button type="button" onClick={screenStream ? stopScreenShare : startScreenShare} className={`w-full sm:w-36 h-14 px-2 py-0 flex items-center justify-center whitespace-nowrap text-sm rounded-lg font-semibold shadow-lg transition-all duration-200 hover:scale-105 hover:brightness-110 active:scale-95 ${screenStream ? "bg-red-600" : "bg-green-600"}`}>{screenStream ? "Stop Sharing" : "🖥️ Share Screen"}</button>
                <button type="button" onClick={leaveMeeting} className="bg-red-600 w-full sm:w-36 h-14 px-2 py-0 flex items-center justify-center whitespace-nowrap text-sm rounded-lg font-semibold shadow-lg transition-all duration-200 hover:scale-105 hover:brightness-110 active:scale-95">Leave Meeting</button>
            </div>
            {showLeaveDialog && (
                <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
                    <div className="bg-linear-to-br from-slate-900 to-slate-800 border border-white/10 rounded-2xl p-6 sm:p-8 w-full max-w-md shadow-2xl shadow-black/50">
                        <h2 className="text-2xl font-bold text-white mb-3 tracking-tight">Leaving the <span className="text-violet-400">Meeting?</span></h2>
                        <p className="text-slate-400 text-sm sm:text-base mb-6 leading-relaxed">Select a participant to transfer host privileges before leaving.</p>
                        <select value={selectedHost} onChange={(e) => setSelectedHost(e.target.value)} className="w-full bg-slate-950 border border-white/10 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 rounded-lg p-3.5 text-white outline-none transition-all duration-200">
                            <option value="">Select a new host</option>
                            {otherParticipants.map((participant) => (
                                <option key={participant.socketId} value={participant.socketId}>{participant.name}</option>
                            ))}
                        </select>
                        <button type="button" disabled={!selectedHost} onClick={() => {socket.emit("transfer-host", { meetingId, newHostSocketId: selectedHost })}} className="w-full bg-violet-600 hover:bg-violet-500 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed p-3.5 rounded-lg font-semibold shadow-lg shadow-violet-900/20 transition-all duration-200 mb-3">Transfer Host & Leave</button>
                        <button type="button" onClick={() => {socket.emit("end-meeting", { meetingId })}} className="w-full bg-red-600 hover:bg-red-500 hover:brightness-110 p-3.5 rounded-lg font-semibold shadow-lg shadow-red-900/20 transition-all duration-200 mb-3">End Meeting for Everyone</button>
                        <button type="button" onClick={() => setShowLeaveDialog(false)} className="w-full bg-slate-700 hover:bg-slate-600 hover:brightness-110 border border-white/10 p-3.5 rounded-lg font-semibold transition-all duration-200">Cancel</button>
                    </div>
                </div>
            )}
        </div>
    )
}

export default MeetingRoom