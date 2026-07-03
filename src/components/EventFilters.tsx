import React from "react";
import { SlidersHorizontal, Layers, MapPin, CheckCircle2 } from "lucide-react";

interface EventFiltersProps {
  selectedCategory: string;
  onCategoryChange: (category: string) => void;
  selectedType: string;
  onTypeChange: (type: string) => void;
  selectedStatus?: string;
  onStatusChange?: (status: string) => void;
  showStatusFilter?: boolean;
}

export const CATEGORIES = [
  "all",
  "Tech",
  "Environment",
  "Design",
  "Business",
  "Music",
  "Health",
  "General"
];

export default function EventFilters({
  selectedCategory,
  onCategoryChange,
  selectedType,
  onTypeChange,
  selectedStatus = "all",
  onStatusChange,
  showStatusFilter = false
}: EventFiltersProps) {
  return (
    <div id="event-filters-root" className="bg-zinc-900/50 border border-zinc-800/80 p-5 rounded-2xl space-y-5">
      <div className="flex items-center gap-2 text-zinc-100 font-medium pb-2 border-b border-zinc-800/60">
        <SlidersHorizontal className="w-4 h-4 text-indigo-400" />
        <span className="text-sm font-semibold tracking-wider uppercase text-zinc-300">Filter Controls</span>
      </div>

      {/* Category selector */}
      <div className="space-y-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500 block">Category</label>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              id={`filter-cat-${cat}`}
              key={cat}
              onClick={() => onCategoryChange(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold tracking-wide uppercase transition-all duration-150 cursor-pointer ${
                selectedCategory === cat
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/10"
                  : "bg-zinc-800/80 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
              }`}
            >
              {cat === "all" ? "All Categories" : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Grid for other selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Event Type selector */}
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500 block">Event Setup</label>
          <div className="flex gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800/50">
            {["all", "online", "offline"].map((type) => (
              <button
                id={`filter-type-${type}`}
                key={type}
                onClick={() => onTypeChange(type)}
                className={`flex-1 text-center py-2 text-xs font-semibold rounded-lg uppercase tracking-wider transition-all cursor-pointer ${
                  selectedType === type
                    ? "bg-zinc-800 text-indigo-400 border border-zinc-700/50"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {type === "all" ? "Any Setup" : type}
              </button>
            ))}
          </div>
        </div>

        {/* Status selector (useful for dashboards / owner event monitoring) */}
        {showStatusFilter && onStatusChange && (
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500 block">Status</label>
            <div className="flex gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800/50">
              {["all", "draft", "published", "completed", "cancelled"].map((status) => (
                <button
                  id={`filter-status-${status}`}
                  key={status}
                  onClick={() => onStatusChange(status)}
                  className={`flex-1 text-center py-2 text-xs font-semibold rounded-lg uppercase tracking-wider transition-all cursor-pointer ${
                    selectedStatus === status
                      ? "bg-zinc-800 text-indigo-400 border border-zinc-700/50"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  {status === "all" ? "Any Status" : status}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
