import React from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import ProtectedRoute from "./components/ProtectedRoute";

import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import Dashboard from "./pages/Dashboard";
import CreateEvent from "./pages/CreateEvent";
import EditEvent from "./pages/EditEvent";
import EventDetails from "./pages/EventDetails";
import EventListing from "./pages/EventListing";
import MyEvents from "./pages/MyEvents";
import MyTickets from "./pages/MyTickets";
import EventRegistrations from "./pages/EventRegistrations";
import AnalyticsDashboard from "./pages/AnalyticsDashboard";
import EventPerformance from "./pages/EventPerformance";
import AiEventAssistant from "./pages/AiEventAssistant";
import Recommendations from "./pages/Recommendations";
import FeedbackSubmission from "./pages/FeedbackSubmission";
import EventReflection from "./pages/EventReflection";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="flex flex-col min-h-screen bg-zinc-50 font-sans tracking-tight antialiased selection:bg-emerald-500/20 selection:text-emerald-900">
          
          {/* Main header block */}
          <Navbar />

          {/* Dynamic Content Frame with flex-grow to push footer down */}
          <main className="flex-grow">
            <Routes>
              {/* Unrestricted public events discovery feed */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/events" element={<EventListing />} />
              <Route path="/event/:id" element={<EventDetails />} />

              {/* Secure portals */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Role-Based Protected Routes */}
              <Route 
                path="/dashboard" 
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/create-event" 
                element={
                  <ProtectedRoute>
                    <CreateEvent />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/ai-event-assistant" 
                element={
                  <ProtectedRoute>
                    <AiEventAssistant />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/edit-event/:id" 
                element={
                  <ProtectedRoute>
                    <EditEvent />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/my-events" 
                element={
                  <ProtectedRoute>
                    <MyEvents />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/my-tickets" 
                element={
                  <ProtectedRoute>
                    <MyTickets />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/recommendations" 
                element={
                  <ProtectedRoute>
                    <Recommendations />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/event/:eventId/registrations" 
                element={
                  <ProtectedRoute>
                    <EventRegistrations />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/dashboard/analytics" 
                element={
                  <ProtectedRoute>
                    <AnalyticsDashboard />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/dashboard/event-performance/:eventId" 
                element={
                  <ProtectedRoute>
                    <EventPerformance />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/event/:eventId/feedback" 
                element={
                  <ProtectedRoute>
                    <FeedbackSubmission />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/dashboard/reflection/:eventId" 
                element={
                  <ProtectedRoute>
                    <EventReflection />
                  </ProtectedRoute>
                } 
              />
              
              {/* Catch-all redirect to Home page */}
              <Route path="*" element={<LandingPage />} />
            </Routes>
          </main>

          {/* Persistent global footer */}
          <Footer />

        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
