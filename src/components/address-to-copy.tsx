"use client";

import { useEffect, useState } from "react";

/** In fours, so it can be checked by eye. Selecting it still copies it whole. */
export function Address({ address, className = "" }: { address: string; className?: string }) {
  const parts = [address.slice(0, 2), ...address.slice(2).match(/.{1,4}/g)!];
  return (
    <span className={`address ${className}`} translate="no">
      {parts.map((part, index) => (
        <span key={index}>{part}</span>
      ))}
    </span>
  );
}

export function CopyButton({ text, children }: { text: string; children: string }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className="button-quiet"
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => setCopied("yes"),
          () => setCopied("no"),
        )
      }
    >
      <span aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Select it to copy" : children}</span>
    </button>
  );
}
