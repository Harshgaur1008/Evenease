import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Calendar, User, LogOut, Menu, X, Database } from "lucide-react";

export default function Navbar() {
  const { user, logout, dbStatus } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setIsOpen(false);
    navigate("/");
  };

  const isActive = (path: string) => location.pathname === path;

  // Render a clean database health node
  const renderDbBadge = () => {
    if (!dbStatus) return null;
    return (
      <div 
        className={`hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold tracking-wider uppercase cursor-default border transition-all duration-300 ${
          dbStatus.fallback 
            ? "bg-amber-500/10 text-amber-400 border-amber-500/25" 
            : "bg-indigo-500/10 text-indigo-400 border-indigo-500/25"
        }`}
        title={dbStatus.connectionType}
      >
        <Database className="w-3 h-3" />
        <span>{dbStatus.fallback ? "Sandbox DB" : "MongoDB Atlas"}</span>
      </div>
    );
  };

  return (
    <nav className="sticky top-0 z-50 bg-[#050505]/90 backdrop-blur-md border-b border-white/10 shadow-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-20">
          {/* Logo & Navigation */}
          <div className="flex items-center">
            <Link to="/" className="flex items-center gap-2.5 text-xl font-medium tracking-tight text-white hover:opacity-95">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold text-base tracking-normal">
                E
              </div>
              <span className="font-sans font-semibold">Event<span className="text-indigo-400">Ease</span></span>
            </Link>

            {/* General links */}
            <div className="hidden md:ml-10 md:flex md:space-x-2">
              <Link 
                to="/" 
                className={`px-4 py-2 rounded-lg text-sm font-medium tracking-wide uppercase transition-colors ${
                  isActive("/") ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20" : "text-white/60 hover:text-white"
                }`}
              >
                Discover
              </Link>
              <Link 
                to="/events" 
                className={`px-4 py-2 rounded-lg text-sm font-medium tracking-wide uppercase transition-colors ${
                  isActive("/events") ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20" : "text-white/60 hover:text-white"
                }`}
              >
                Browse Events
              </Link>
              {user && (
                <>
                  <Link 
                    to="/dashboard" 
                    className={`px-4 py-2 rounded-lg text-sm font-medium tracking-wide uppercase transition-colors ${
                      isActive("/dashboard") ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20" : "text-white/60 hover:text-white"
                    }`}
                  >
                    Dashboard
                  </Link>
                  <Link 
                    to="/my-events" 
                    className={`px-4 py-2 rounded-lg text-sm font-medium tracking-wide uppercase transition-colors ${
                      isActive("/my-events") ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20" : "text-white/60 hover:text-white"
                    }`}
                  >
                    {user.role === "organizer" ? "My Listings" : "My RSVPs"}
                  </Link>
                  {user.role === "attendee" && (
                    <Link 
                      id="nav-recs-link"
                      to="/recommendations" 
                      className={`px-4 py-2 rounded-lg text-sm font-medium tracking-wide uppercase transition-colors ${
                        isActive("/recommendations") ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20" : "text-white/60 hover:text-white"
                      }`}
                    >
                      AI Matches
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Database state marker and Account indicators */}
          <div className="hidden md:flex items-center space-x-5">
            {renderDbBadge()}

            {user ? (
              <div className="flex items-center space-x-4 pl-4 border-l border-white/10">
                <div className="text-right">
                  <p className="text-sm font-medium text-white leading-tight">{user.name}</p>
                  <p className="text-xs text-white/50 font-normal capitalize tracking-wider">{user.role}</p>
                </div>
                
                <Link 
                  to="/dashboard" 
                  className="w-9 h-9 rounded-full bg-indigo-600/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-bold text-sm hover:bg-indigo-600/20 transition-all duration-150"
                >
                  {user.name.charAt(0).toUpperCase()}
                </Link>

                <button 
                  onClick={handleLogout} 
                  className="p-2 hover:bg-red-500/10 text-white/40 hover:text-red-400 rounded-lg transition-colors duration-150 cursor-pointer"
                  title="Logout"
                >
                  <LogOut className="w-4.5 h-4.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center space-x-4">
                <Link 
                  to="/login" 
                  className="text-sm font-medium text-white/75 hover:text-white transition-colors"
                >
                  Login
                </Link>
                <Link 
                  to="/register" 
                  className="px-5 py-2.5 bg-white text-black text-sm font-semibold rounded-full hover:bg-zinc-200 shadow-lg transform active:scale-95 transition-all duration-150"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>

          {/* Mobile menu toggle */}
          <div className="flex items-center md:hidden">
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="inline-flex items-center justify-center p-2 rounded-lg text-white/60 hover:text-white hover:bg-white/10 focus:outline-hidden"
              aria-expanded="false"
            >
              {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile drawer */}
      {isOpen && (
        <div className="md:hidden bg-[#0c0c0c] border-b border-white/10 px-4 pt-2 pb-6 space-y-2">
          <Link
            to="/"
            onClick={() => setIsOpen(false)}
            className={`block px-4 py-2.5 rounded-lg text-base font-semibold ${
              isActive("/") ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20" : "text-white/70 hover:bg-white/5 hover:text-white"
            }`}
          >
            Discover Events
          </Link>
          {user && (
            <Link
              to="/dashboard"
              onClick={() => setIsOpen(false)}
              className={`block px-4 py-2.5 rounded-lg text-base font-semibold ${
                isActive("/dashboard") ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20" : "text-white/70 hover:bg-white/5 hover:text-white"
              }`}
            >
              My Dashboard
            </Link>
          )}

          {/* Mobile DB status row */}
          {dbStatus && (
            <div className="px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-white/40 bg-white/5 rounded-lg">
              <span>Database Status</span>
              <span className={dbStatus.fallback ? "text-amber-400" : "text-indigo-400"}>
                {dbStatus.fallback ? "Sandbox Dev Mode" : "MongoDB Atlas"}
              </span>
            </div>
          )}

          <div className="pt-4 pb-2 border-t border-white/10">
            {user ? (
              <div className="space-y-4">
                <div className="flex items-center px-4 space-x-3">
                  <div className="w-10 h-10 rounded-full bg-indigo-600/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-bold text-lg">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="text-base font-bold text-white">{user.name}</div>
                    <div className="text-sm font-medium text-white/50 capitalize">{user.role}</div>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-base font-bold text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="flex flex-col space-y-2.5 px-4">
                <Link
                  to="/login"
                  onClick={() => setIsOpen(false)}
                  className="w-full py-2.5 text-center text-sm font-semibold text-white/80 hover:text-white hover:bg-white/5 rounded-lg border border-white/10"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setIsOpen(false)}
                  className="w-full py-2.5 text-center text-sm font-semibold text-black bg-white hover:bg-zinc-200 rounded-lg"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}

