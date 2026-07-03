import React from "react";
import { Link } from "react-router-dom";
import { Calendar, Heart } from "lucide-react";

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#050505] text-zinc-400 border-t border-white/10 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Row */}
          <div className="md:col-span-2 space-y-4">
            <Link to="/" className="flex items-center gap-2.5 text-xl font-medium tracking-tight text-white">
              <div className="w-7 h-7 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold text-xs">
                E
              </div>
              <span className="font-semibold">Event<span className="text-indigo-400">Ease</span></span>
            </Link>
            <p className="text-sm text-zinc-500 max-w-sm leading-relaxed font-light">
              Empowering organizers and creative communities worldwide. Host beautiful, functional meetups, conferences, and custom events seamlessly with EventEase's modern, containerized architecture.
            </p>
          </div>

          {/* Quick Nav Options */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Platform</h3>
            <ul className="mt-4 space-y-2 text-sm font-light">
              <li>
                <Link to="/" className="hover:text-indigo-400 text-zinc-400 transition-colors duration-150">Discover Events</Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-indigo-400 text-zinc-400 transition-colors duration-150">Create Account</Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-indigo-400 text-zinc-400 transition-colors duration-150">Organizer Portal</Link>
              </li>
            </ul>
          </div>

          {/* Contact Details placeholder */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Platform Engine</h3>
            <ul className="mt-4 space-y-2 text-sm font-light text-zinc-500">
              <li className="text-xs">
                Built and compiled with Vite + TypeScript React.
              </li>
              <li className="text-xs text-indigo-400/80">
                Supports real-time Express endpoints, JWT validation, and durable container memory stores.
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <p className="text-zinc-600 font-light">
            &copy; {currentYear} EventEase. All rights reserved. Registered statically on Cloud Run containers.
          </p>
          <p className="flex items-center gap-1 text-zinc-600 font-light">
            Crafted with <Heart className="w-3.5 h-3.5 text-rose-500/80 fill-rose-500/20" /> for organizers worldwide.
          </p>
        </div>
      </div>
    </footer>
  );
}

