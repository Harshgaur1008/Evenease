import React, { useState, useEffect } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Mail, Lock, AlertCircle, ArrowRight, CheckCircle } from "lucide-react";

export default function LoginPage() {
  const { login, user, token } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Get query values or default route destinations
  const from = location.state?.from?.pathname || "/dashboard";
  const stateMessage = location.state?.message || "";

  useEffect(() => {
    // If already validated, redirect straightaway
    if (token && user) {
      navigate(from, { replace: true });
    }
  }, [token, user, navigate, from]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!email || !password) {
      setErrorMessage("Please fill in all security parameter fields.");
      return;
    }

    try {
      setLoading(true);
      const res = await login(email, password);
      
      if (res.success) {
        setSuccessMessage(res.message);
        setTimeout(() => {
          navigate(from, { replace: true });
        }, 1000);
      } else {
        setErrorMessage(res.message);
      }
    } catch (err) {
      setErrorMessage("Service connection timed out. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Helper helper to load prefilled dev profiles
  const handleQuickLogin = (role: "organizer" | "attendee") => {
    if (role === "organizer") {
      setEmail("organizer@eventease.com");
      setPassword("password123");
    } else {
      setEmail("attendee@eventease.com");
      setPassword("password123");
    }
    setErrorMessage("");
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
          Sign In to <span className="text-indigo-300 font-normal">EventEase</span>
        </h2>
        <p className="mt-2 text-sm text-zinc-500 font-light">
          Securely authenticate credentials to manage your experiences.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-[#0c0c0c] border border-white/10 py-10 px-6 sm:px-10 shadow-2xl rounded-2xl">
          
          {/* Notification prompts */}
          {stateMessage && !errorMessage && !successMessage && (
            <div className="mb-5 bg-indigo-500/10 border border-indigo-500/20 p-3.5 rounded-xl flex items-start gap-2.5 text-xs text-indigo-300">
              <CheckCircle className="w-4 h-4 text-indigo-400 flex-shrink-0 mt-0.5" />
              <span>{stateMessage}</span>
            </div>
          )}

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

          {/* Core Login form */}
          <form className="space-y-5" onSubmit={handleSubmit}>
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
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="organizer@eventease.com"
                  className="w-full pl-11 pr-4 py-3 bg-[#050505] border border-white/10 focus:border-indigo-500 rounded-xl text-white text-sm placeholder-zinc-600 outline-hidden transition-all font-light"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-[11px] font-bold text-zinc-400 uppercase tracking-widest mb-2">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-zinc-500" />
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full pl-11 pr-4 py-3 bg-[#050505] border border-white/10 focus:border-indigo-500 rounded-xl text-white text-sm placeholder-zinc-600 outline-hidden transition-all font-light"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm rounded-xl shadow-lg active:scale-98 transition-all cursor-pointer ${
                loading ? "opacity-75 cursor-not-allowed" : ""
              }`}
            >
              {loading ? "Verifying Credentials..." : "Access Your Space"}
            </button>
          </form>

          {/* Staging sandbox credentials convenience options */}
          <div className="mt-8 pt-8 border-t border-white/5">
            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-3.5 text-center">
              Sandbox Pilot Profiles
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleQuickLogin("organizer")}
                className="px-3 py-2.5 border border-white/10 hover:border-indigo-500/50 hover:bg-indigo-500/5 text-xs font-semibold rounded-lg text-zinc-300 transition-colors flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              >
                <span className="text-white text-xs">Emily Organizer</span>
                <span className="text-[9px] text-zinc-500 font-normal">Host Panel</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin("attendee")}
                className="px-3 py-2.5 border border-white/10 hover:border-indigo-500/50 hover:bg-indigo-500/5 text-xs font-semibold rounded-lg text-zinc-300 transition-colors flex flex-col items-center justify-center gap-0.5 cursor-pointer"
              >
                <span className="text-white text-xs">Alex Attendee</span>
                <span className="text-[9px] text-zinc-500 font-normal">Subscriber</span>
              </button>
            </div>
            <p className="text-[10px] text-center text-zinc-600 mt-3 font-light">
              *Requires no external configuration for Sandbox database mode.
            </p>
          </div>

          <p className="mt-8 text-center text-xs text-zinc-400 font-light">
            Don't have an EventEase account?{" "}
            <Link to="/register" className="font-semibold text-indigo-400 hover:text-indigo-300 transition-colors">
              Create an account <ArrowRight className="inline w-3.5 h-3.5 ml-0.5" />
            </Link>
          </p>

        </div>
      </div>
    </div>
  );
}

