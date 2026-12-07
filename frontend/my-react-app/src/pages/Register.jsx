import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"

function Register() {
    const navigate = useNavigate()
    const [formData, setFormData] = useState({
        name: "",
        username: "",
        password: ""
    })
    const [error, setError] = useState("")
    const [loading, setLoading] = useState(false)
    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        })
    }
    const handleRegister = async (e) => {
        e.preventDefault()
        setError("")
        setLoading(true)

        try {
            const response = await fetch(`${import.meta.env.VITE_API_URL}/api/users/register`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(formData)
            })
            const data = await response.json()
            if(!response.ok) {
                throw new Error(data.message || "Registration failed") 
            }
            alert("Registration successful! Please login.")
            navigate("/login")
        
        } catch(error) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }
    return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
            <div className="bg-linear-to-br from-slate-900 via-slate-900 to-violet-950/40 border border-white/10 p-8 sm:p-10 rounded-2xl w-full max-w-md shadow-2xl shadow-violet-950/20">
                <h1 className="text-3xl sm:text-4xl font-bold text-white text-center mb-3 tracking-tight">Create <span className="text-violet-400">Account</span></h1>
                <p className="text-slate-400 text-center mb-8 text-sm sm:text-base">Create your account and start connecting with <span className="text-violet-300 font-medium">ConnectMeet</span></p>
                {error && (
                    <p className="text-red-400 text-sm mb-4 bg-red-500/10 border border-red-500/20 rounded-lg p-3">{error}</p>
                )}
                <form onSubmit={handleRegister} className="space-y-4">
                    <input type="text" name="name" placeholder="Full Name" value={formData.name} onChange={handleChange} required className="w-full p-3.5 rounded-lg bg-slate-800/80 border border-white/10 text-white outline-none transition-all duration-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 placeholder:text-slate-500" />
                    <input type="text" name="username" placeholder="Username" value={formData.username} onChange={handleChange} required className="w-full p-3.5 rounded-lg bg-slate-800/80 border border-white/10 text-white outline-none transition-all duration-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 placeholder:text-slate-500" />
                    <input type="password" name="password" placeholder="Password" value={formData.password} onChange={handleChange} required className="w-full p-3.5 rounded-lg bg-slate-800/80 border border-white/10 text-white outline-none transition-all duration-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 placeholder:text-slate-500" />
                    <button type="submit" disabled={loading}  className="w-full bg-violet-600 hover:bg-violet-500 text-white p-3.5 rounded-lg font-semibold shadow-lg shadow-violet-900/20 transition-all duration-300 hover:shadow-violet-800/40 disabled:opacity-50 disabled:cursor-not-allowed">{loading ? "Creating Account..." : "Register"}</button>
                </form>
                <p className="text-slate-400 text-center mt-8 text-sm">Already have an account?{" "}<Link to="/login" className="text-violet-400 hover:text-violet-300 font-semibold transition-colors duration-200">Login</Link></p>
            </div>
        </div>
    )
}

export default Register