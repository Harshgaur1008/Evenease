import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { collection, getDocs, query } from "firebase/firestore";
import SearchBar from "../components/SearchBar";
import EventFilters from "../components/EventFilters";
import EventCard from "../components/EventCard";
import LoadingSpinner from "../components/LoadingSpinner";
import { SlidersHorizontal, ArrowUpDown, RefreshCw, Calendar, Tag } from "lucide-react";
import { Event } from "../types";

export default function EventListing() {
  const { user } = useAuth();
  
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  // Filters state
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedType, setSelectedType] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "alphabetical" | "price">("newest");

  // Pagination bounds
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 6;

  // Fetch events list
  const loadAllEvents = async () => {
    try {
      setLoading(true);
      setErrorMsg("");

      const q = query(collection(db, "events"));
      let querySnapshot;
      try {
        querySnapshot = await getDocs(q);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, "events");
        return;
      }

      const fetched: Event[] = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fetched.push({
          id: docSnap.id,
          _id: docSnap.id,
          title: data.title || "",
          description: data.description || "",
          category: data.category || "General",
          location: data.location || "",
          eventType: data.eventType || "offline",
          startDate: data.startDate || data.date || "",
          endDate: data.endDate || data.date || "",
          maxAttendees: data.maxAttendees || data.capacity || 100,
          ticketPrice: data.ticketPrice || 0,
          bannerImage: data.bannerImage || data.image || "",
          organizerId: data.organizerId || "",
          organizerName: data.organizerName || "",
          status: data.status || "published",
          attendees: data.attendees || [],
          createdAt: data.createdAt || ""
        });
      });

      setEvents(fetched);
    } catch (err) {
      console.error("Failed to list gather listings:", err);
      setErrorMsg("Failed to synchronize listings from Cloud infrastructure.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllEvents();
  }, []);

  // Filter & sort logic applied dynamically
  const getFilteredEvents = () => {
    let result = [...events];

    // 1. Only display published listings on the public listing panel (drafts are private)
    result = result.filter(evt => evt.status !== "draft");

    // 2. Category selection
    if (selectedCategory && selectedCategory !== "all") {
      result = result.filter(evt => evt.category.toLowerCase() === selectedCategory.toLowerCase());
    }

    // 3. Event Type selection
    if (selectedType && selectedType !== "all") {
      result = result.filter(evt => evt.eventType?.toLowerCase() === selectedType.toLowerCase());
    }

    // 4. Search search matched indices
    if (search.trim()) {
      const queryTerm = search.toLowerCase();
      result = result.filter(evt =>
        evt.title.toLowerCase().includes(queryTerm) ||
        evt.description.toLowerCase().includes(queryTerm) ||
        evt.location.toLowerCase().includes(queryTerm)
      );
    }

    // 5. Apply sorting indexes
    result.sort((a, b) => {
      if (sortBy === "newest") {
        const tA = a.startDate ? new Date(a.startDate).getTime() : 0;
        const tB = b.startDate ? new Date(b.startDate).getTime() : 0;
        return tB - tA;
      }
      if (sortBy === "oldest") {
        const tA = a.startDate ? new Date(a.startDate).getTime() : 0;
        const tB = b.startDate ? new Date(b.startDate).getTime() : 0;
        return tA - tB;
      }
      if (sortBy === "alphabetical") {
        return a.title.localeCompare(b.title);
      }
      if (sortBy === "price") {
        return (a.ticketPrice || 0) - (b.ticketPrice || 0);
      }
      return 0;
    });

    return result;
  };

  const filtered = getFilteredEvents();

  // Handle page resets when filters alternate
  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedCategory, selectedType, sortBy]);

  // Pagination calculation
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE) || 1;
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const paginatedEvents = filtered.slice(startIndex, startIndex + PAGE_SIZE);

  return (
    <div id="event-listing-view" className="bg-[#050505] min-h-screen text-zinc-100 py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* Page Head */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-850">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3.5xl font-extrabold text-white tracking-tight leading-none flex items-center gap-2">
              <Calendar className="w-8 h-8 text-indigo-400" />
              <span>Catalog Discovery</span>
            </h1>
            <p className="text-xs text-zinc-450 font-medium">
              Filter through {filtered.length} immersive active events and claim your reserved seats instantly.
            </p>
          </div>

          {/* Sort Controller bar */}
          <div className="flex items-center gap-2">
            <button
              id="reload-listings-btn"
              onClick={loadAllEvents}
              className="p-3 bg-zinc-900 hover:bg-zinc-805 border border-zinc-800 text-zinc-400 hover:text-white rounded-xl transition-all cursor-pointer"
              title="Refresh Listings"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <div className="relative">
              <select
                id="sorting-dropdown"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="pl-9 pr-4 py-3 bg-zinc-900 border border-zinc-800 text-zinc-300 text-xs font-bold rounded-xl focus:border-indigo-505 outline-hidden cursor-pointer"
              >
                <option value="newest">Newest Schedule</option>
                <option value="oldest">Oldest Schedule</option>
                <option value="alphabetical">Name (A-Z)</option>
                <option value="price">Price (Low-High)</option>
              </select>
              <span className="absolute left-3.5 top-3 text-zinc-500">
                <ArrowUpDown className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
        </div>

        {/* Filters and cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          
          {/* Filters column */}
          <div className="lg:col-span-1 h-fit sticky top-24 space-y-4">
            <EventFilters
              selectedCategory={selectedCategory}
              onCategoryChange={setSelectedCategory}
              selectedType={selectedType}
              onTypeChange={setSelectedType}
            />
          </div>

          {/* Listings Feed column */}
          <div className="lg:col-span-3 space-y-8">
            <SearchBar value={search} onChange={setSearch} />

            {errorMsg && (
              <div id="listing-error-banner" className="p-4 bg-red-500/10 border border-red-500/25 text-red-400 rounded-2xl text-xs font-bold">
                {errorMsg}
              </div>
            )}

            {loading ? (
              <LoadingSpinner message="Querying experience indexes..." />
            ) : filtered.length === 0 ? (
              <div id="listing-empty-slate" className="text-center py-20 bg-zinc-900/40 border border-zinc-850 rounded-3xl space-y-4 p-8">
                <div className="w-12 h-12 bg-indigo-505/10 rounded-2xl border border-indigo-500/10 flex items-center justify-center mx-auto text-indigo-400">
                  <SlidersHorizontal className="w-5 h-5 animate-bounce" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-zinc-200">No events matched</h3>
                  <p className="text-xs text-zinc-450 font-medium">Try broadening your active search keywords or adjusting filter controls.</p>
                </div>
              </div>
            ) : (
              <div id="listings-inner-grid" className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {paginatedEvents.map((evt) => (
                  <EventCard
                    key={evt.id || evt._id}
                    event={evt}
                    currentUserId={user?.id}
                  />
                ))}
              </div>
            )}

            {/* Pagination block */}
            {filtered.length > PAGE_SIZE && (
              <div id="listing-pagination-controls" className="pt-4 flex items-center justify-center gap-1.5 border-t border-zinc-850">
                <button
                  id="page-prev-btn"
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  className="px-3.5 py-2.5 bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-950/50 text-zinc-400 disabled:text-zinc-650 font-semibold text-xs border border-zinc-850 rounded-xl cursor-pointer disabled:cursor-not-allowed uppercase tracking-wider"
                >
                  Prev
                </button>

                {Array.from({ length: totalPages }).map((_, idx) => {
                  const num = idx + 1;
                  return (
                    <button
                      id={`page-btn-${num}`}
                      key={num}
                      onClick={() => setCurrentPage(num)}
                      className={`w-9 h-9 font-mono text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                        currentPage === num
                          ? "bg-indigo-605 text-white border-indigo-600 shadow-md shadow-indigo-600/10"
                          : "bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border-zinc-850"
                      }`}
                    >
                      {num}
                    </button>
                  );
                })}

                <button
                  id="page-next-btn"
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
                  className="px-3.5 py-2.5 bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-950/50 text-zinc-400 disabled:text-zinc-650 font-semibold text-xs border border-zinc-850 rounded-xl cursor-pointer disabled:cursor-not-allowed uppercase tracking-wider"
                >
                  Next
                </button>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
