import React, { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Star, ArrowLeft, Send, Sparkles, MessageSquare, CheckCircle, AlertTriangle, RefreshCw } from "lucide-react";
import LoadingSpinner from "../components/LoadingSpinner";

export default function FeedbackSubmission() {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { token, user } = useAuth();

  const [event, setEvent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [feedbackText, setFeedbackText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  useEffect(() => {
    const fetchEvent = async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/events/${eventId}`);
        if (!res.ok) {
          throw new Error("Could not retrieve event info.");
        }
        const data = await res.json();
        if (data.success) {
          setEvent(data.event);
        } else {
          setErrorMsg(data.message || "Failed to load event.");
        }
      } catch (err: any) {
        setErrorMsg(err.message || "An error occurred while loading event details.");
      } finally {
        setLoading(false);
      }
    };

    if (eventId) {
      fetchEvent();
    }
  }, [eventId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setErrorMsg("Please authenticate to submit your feedback.");
      return;
    }

    if (rating === 0) {
      setErrorMsg("Please select a star rating (1 to 5).");
      return;
    }

    if (!feedbackText.trim()) {
      setErrorMsg("Please enter a short review of your experience.");
      return;
    }

    try {
      setSubmitting(true);
      setErrorMsg("");

      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          eventId,
          rating,
          feedbackText: feedbackText.trim()
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Failed to submit feedback.");
      }

      setSubmitSuccess(true);
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred while submitting feedback.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        
        {/* Back Link */}
        <button
          onClick={() => navigate(`/event/${eventId}`)}
          className="inline-flex items-center text-zinc-400 hover:text-emerald-400 transition-colors mb-8 text-sm group"
          id="btn-back-to-event"
        >
          <ArrowLeft className="w-4 h-4 mr-2 group-hover:-translate-x-1 transition-transform" />
          Back to Event Details
        </button>

        {submitSuccess ? (
          <div className="bg-zinc-900 border border-emerald-500/30 rounded-3xl p-8 text-center shadow-2xl relative overflow-hidden">
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-emerald-500/10 rounded-full blur-2xl" />
            <div className="w-16 h-16 bg-emerald-500/15 rounded-full flex items-center justify-center mx-auto mb-6 border border-emerald-500/30">
              <CheckCircle className="w-8 h-8 text-emerald-400" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight mb-3 text-zinc-100">Review Submitted Successfully!</h2>
            <p className="text-zinc-400 text-sm mb-8 leading-relaxed max-w-md mx-auto">
              Thank you for sharing your experience. Your feedback assists coordinators in refining future events and elevating community engagement.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to={`/event/${eventId}`}
                className="w-full sm:w-auto px-6 py-2.5 bg-zinc-800 text-zinc-100 rounded-xl hover:bg-zinc-700 transition-colors text-sm font-medium border border-zinc-700"
                id="link-view-event-again"
              >
                Return to Event
              </Link>
              <Link
                to="/my-tickets"
                className="w-full sm:w-auto px-6 py-2.5 bg-emerald-500 text-zinc-950 rounded-xl hover:bg-emerald-400 transition-colors text-sm font-bold shadow-lg shadow-emerald-500/10"
                id="link-view-my-tickets"
              >
                Go to My Passes
              </Link>
            </div>
          </div>
        ) : (
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-2xl" />
            
            <div className="mb-8">
              <span className="px-3 py-1 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 rounded-full text-xs font-semibold tracking-wide uppercase">
                Post-Event Review
              </span>
              <h1 className="text-3xl font-extrabold tracking-tight text-zinc-100 mt-3">
                {event?.title || "Event Review"}
              </h1>
              <p className="text-zinc-400 text-sm mt-1.5">
                We'd love to hear your thoughts! Help us evaluate structural performance and design layouts.
              </p>
            </div>

            {errorMsg && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-4 flex items-start gap-3 mb-6" id="feedback-error-box">
                <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div className="text-xs text-red-300 leading-relaxed">{errorMsg}</div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              
              {/* Star Rating Selection */}
              <div>
                <label className="block text-xs font-bold text-zinc-300 tracking-wider uppercase mb-3">
                  Overall Rating
                </label>
                <div className="flex items-center gap-2" id="star-rating-selector">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      className="p-1 text-zinc-600 hover:scale-110 transition-transform"
                      title={`${star} Stars`}
                    >
                      <Star
                        className={`w-10 h-10 transition-colors ${
                          star <= (hoverRating || rating)
                            ? "fill-amber-400 text-amber-400"
                            : "text-zinc-700"
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-zinc-500 mt-2 italic">
                  {rating === 1 && "Poor — Highly disappointed"}
                  {rating === 2 && "Fair — Room for major improvements"}
                  {rating === 3 && "Good — Average experience"}
                  {rating === 4 && "Very Good — Satisfactory and engaging"}
                  {rating === 5 && "Excellent — Absolutely phenomenal!"}
                </p>
              </div>

              {/* Written Review */}
              <div>
                <label htmlFor="feedback-comment" className="block text-xs font-bold text-zinc-300 tracking-wider uppercase mb-3">
                  Written Feedback
                </label>
                <textarea
                  id="feedback-comment"
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  rows={5}
                  placeholder="Share details about what went well, session scheduling pacing, interactive segments, or elements to refine..."
                  className="w-full bg-zinc-950/80 border border-zinc-800 rounded-2xl p-4 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all resize-none"
                  maxLength={1000}
                />
                <div className="text-[10.5px] text-zinc-500 mt-1 flex justify-between">
                  <span>Honest constructive comments highly valued.</span>
                  <span>{feedbackText.length}/1000 chars</span>
                </div>
              </div>

              {/* Form Actions */}
              <div className="pt-4 border-t border-zinc-800/60 flex flex-col sm:flex-row items-center justify-between gap-4">
                <span className="text-[11px] text-zinc-500 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-zinc-500" />
                  Your survey will be processed by our AI Reflection Engine
                </span>
                
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white rounded-xl transition-colors font-bold text-sm cursor-pointer shadow-lg shadow-indigo-600/10"
                  id="btn-submit-feedback"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                      Submitting Feedback...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4 mr-2" />
                      Submit Review
                    </>
                  )}
                </button>
              </div>

            </form>
          </div>
        )}

      </div>
    </div>
  );
}
