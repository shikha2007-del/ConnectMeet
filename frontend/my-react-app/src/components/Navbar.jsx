import { Link, useNavigate } from "react-router-dom"

function Navbar() {
    const navigate = useNavigate()
    const token = localStorage.getItem("token")
    const user = JSON.parse(localStorage.getItem("user") || "null")
    const handleLogout = () => {
        localStorage.removeItem("token")
        localStorage.removeItem("user")
        navigate("/login")
    }
    return (
        <nav className="sticky top-0 z-50 flex items-center justify-between gap-2 px-3 sm:px-6 lg:px-16 py-4 bg-slate-950/90 backdrop-blur-xl border-b border-white/10 shadow-lg shadow-black/10">
            <Link to="/" className="text-xl sm:text-3xl font-extrabold tracking-tight text-white whitespace-nowrap">Connect<span className="text-violet-400">Meet</span></Link>
            <div className="flex items-center gap-2 sm:gap-5 whitespace-nowrap">
                {token ? (
                    <>
                        <div className="flex items-center gap-2 sm:gap-5">
                            <span className="text-xs sm:text-sm text-slate-300">Hi, <span className="text-violet-400 font-semibold">{user?.name || "User"}</span></span>
                            <Link to="/dashboard" className="text-violet-400 hover:text-violet-200 text-xs sm:text-sm font-semibold transition-colors">Dashboard</Link>
                        </div>
                        <button onClick={handleLogout} className="bg-slate-800 border border-white/10 hover:bg-red-600 hover:border-red-500 px-3 sm:px-5 py-2 rounded-lg text-white text-xs sm:text-sm font-medium transition-all duration-300">Logout</button>
                    </>
                ) : (
                    <>
                        <Link to="/login" className="text-slate-300 hover:text-violet-400 text-xs sm:text-sm font-medium transition-colors duration-300">Login</Link>
                        <Link to="/register" className="bg-violet-600 hover:bg-violet-500 px-3 sm:px-5 py-2 rounded-lg text-white text-xs sm:text-sm font-semibold shadow-lg shadow-violet-900/20 transition-all duration-300 hover:shadow-violet-800/40">Sign Up</Link>
                    </>
                )}
            </div>
        </nav>
    )
}

export default Navbar