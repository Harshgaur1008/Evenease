import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { User as UserIcon, Mail, Lock, Shield, AlertCircle, ArrowRight, CheckCircle } from "lucide-react";
import { UserRole } from "../types";

export default function RegisterPage() {
  const { register, user, token } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("attendee");
  
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    if (token && user) {
      navigate("/dashboard", { replace: true });
    }
  }, [token, user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!name || !email || !password || !role) {
      setErrorMessage("Please complete all signup metrics.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("Security restriction: Password must contain at least 6 characters.");
      return;
    }

    try {
      setLoading(true);
      const res = await register(name, email, password, role);
      
      if (res.success) {
        setSuccessMessage(res.message);
        setTimeout(() => {
          navigate("/dashboard", { replace: true });
        }, 1200);
      } else {
        setErrorMessage(res.message);
      }
    } catch (err) {
      setErrorMessage("Service connection timed out during submission.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] flex flex-col justify-center py-16 px-4 sm:px-6 lg:px-8 relative overflow-hidden text-zinc-100">
      {/* Background ambient lighting */}
      <div className="absolute top-1/4 right-1/4 w-[400px] h-[400px] bg-indigo-600/10 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-1/4 left-1/4 w-[400px] h-[400px] bg-purple-600/10 rounded-full blur-[120px] pointer-events-none"></div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 text-center">
        <Link to="/" className="inline-flex items-center gap-2.5 text-2xl font-bold tracking-tight text-white mb-6">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold text-base">
            E
          </div>
          <span>Event<span className="text-indigo-400">Ease</span></span>
        </Link>
        <h2 className="text-3xl font-light text-white tracking-tight font-serif">
          Create Your <span className="text-indigo-300 font-normal">Account</span>
        </h2>
        <p className="mt-2 text-sm text-zinc-500 font-light">
          Choose your role to start booking or scheduling sessions.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-[#0c0c0c] border border-white/10 py-10 px-6 sm:px-10 shadow-2xl rounded-2xl">

          {/* Success / Error notification */}
          {errorMessage && (
            <div className="mb-5 bg-rose-500/10 border border-rose-500/20 p-3.5 rounded-xl flex items-start gap-2.5 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="mb-5 bg-emerald-500/15 border border-emerald-500/20 p-3.5 rounded-xl flex items-start gap-2.5 text-xs text-emerald-300">
              <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            {/* Name Input */}
            <div>
              <label htmlFor="name" className="block text-[11px] font-bold text-zinc-400 uppercase tracking-widest mb-2">
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-500" />
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="John Doe"
                  className="w-full pl-11 pr-4 py-3 bg-[#050505] border border-white/10 focus:border-indigo-500 rounded-xl text-white text-sm placeholder-zinc-600 outline-hidden transition-all font-light"
                />
              </div>
            </div>

            {/* Email Input */}
            <div>
              <label htmlFor="email" className="block text-[11px] font-bold text-zinc-400 uppercase tracking-widest mb-2">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-500" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="john@example.com"
                  className="w-full pl-11 pr-4 py-3 bg-[#050505] border border-white/10 focus:border-indigo-500 rounded-xl text-white text-sm placeholder-zinc-600 outline-hidden transition-all font-light"
                />
              </div>
            </div>

            {/* Password Input */}
            <div>
              <label htmlFor="password" className="block text-[11px] font-bold text-zinc-400 uppercase tracking-widest mb-2">
                Secure Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-500" />
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full pl-11 pr-4 py-3 bg-[#050505] border border-white/10 focus:border-indigo-500 rounded-xl text-white text-sm placeholder-zinc-600 outline-hidden transition-all font-light"
                />
              </div>
            </div>

            {/* Role Radio Select System */}
            <div>
              <label className="block text-[11px] font-bold text-zinc-400 uppercase tracking-widest mb-3.5">
                Select Your Role
              </label>
              
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRole("attendee")}
                  className={`px-4 py-4 border rounded-xl text-left transition-all flex flex-col justify-between h-28 cursor-pointer ${
                    role === "attendee"
                      ? "border-indigo-500 bg-indigo-500/10 text-white shadow-lg shadow-indigo-600/5"
                      : "border-white/10 hover:border-white/20 text-zinc-400 bg-black/20"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center border-2 ${role === "attendee" ? "border-indigo-500" : "border-white/20"}`}>
                      {role === "attendee" && <span className="w-2.5 h-2.5 rounded-full bg-indigo-400"></span>}
                    </span>
                    <Shield className={`w-4 h-4 ${role === "attendee" ? "text-indigo-400" : "text-zinc-500"}`} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold leading-tight">Attendee</p>
                    <p className="text-[10px] text-zinc-500 mt-1">Discover, book, reserve spots</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRole("organizer")}
                  className={`px-4 py-4 border rounded-xl text-left transition-all flex flex-col justify-between h-28 cursor-pointer ${
                    role === "organizer"
                      ? "border-indigo-500 bg-indigo-500/10 text-white shadow-lg shadow-indigo-600/5"
                      : "border-white/10 hover:border-white/20 text-zinc-400 bg-black/20"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center border-2 ${role === "organizer" ? "border-indigo-500" : "border-white/20"}`}>
                      {role === "organizer" && <span className="w-2.5 h-2.5 rounded-full bg-indigo-400"></span>}
                    </span>
                    <Shield className={`w-4 h-4 ${role === "organizer" ? "text-indigo-400" : "text-zinc-500"}`} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold leading-tight">Organizer</p>
                    <p className="text-[10px] text-zinc-500 mt-1">Host and schedule meetups</p>
                  </div>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm rounded-xl shadow-lg active:scale-98 transition-all cursor-pointer mt-2 ${
                loading ? "opacity-75 cursor-not-allowed" : ""
              }`}
            >
              {loading ? "Registering account details..." : "Create Account"}
            </button>
          </form>

          <p className="mt-8 text-center text-xs text-zinc-400 font-light">
            Already have an EventEase account?{" "}
            <Link to="/login" className="font-semibold text-indigo-400 hover:text-indigo-300 transition-colors">
              Log in instead <ArrowRight className="inline w-3.5 h-3.5 ml-0.5" />
            </Link>
          </p>

        </div>
      </div>
    </div>
  );
}

