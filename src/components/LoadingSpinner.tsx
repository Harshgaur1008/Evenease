import React from "react";

interface LoadingSpinnerProps {
  message?: string;
  size?: "sm" | "md" | "lg";
}

export default function LoadingSpinner({ message = "Synchronizing data layers...", size = "md" }: LoadingSpinnerProps) {
  const sizeClasses = {
    sm: "w-5 h-5 border-2",
    md: "w-10 h-10 border-3",
    lg: "w-16 h-16 border-4"
  };

  return (
    <div id="loading-spinner-container" className="flex flex-col items-center justify-center p-12 space-y-4">
      <div
        id="loading-spinner-ring"
        className={`${sizeClasses[size]} rounded-full border-indigo-600/30 border-t-indigo-500 animate-spin`}
      />
      {message && (
        <span id="loading-spinner-msg" className="text-sm font-mono text-zinc-400 tracking-wider">
          {message}
        </span>
      )}
    </div>
  );
}
