import React, { useRef, useState } from "react";

export default function ThemeSlider({ value, onChange }) {
  const trackRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const updateFromClientX = (clientX) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return;
    const pad = 16;
    const usable = Math.max(1, rect.width - pad * 2);
    const ratio = (clientX - (rect.left + pad)) / usable;
    const clamped = Math.max(0, Math.min(1, ratio));
    onChange(Number(clamped.toFixed(3)));
  };

  const handlePointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  // Interpolate track background from warm sunlit sky -> twilight -> starry night
  const trackBg =
    value < 0.5
      ? `linear-gradient(90deg, rgba(251, 191, 36, ${0.28 - value * 0.2}), rgba(200, 90, 50, 0.14))`
      : `linear-gradient(90deg, rgba(40, 42, 58, 0.85), rgba(18, 19, 28, 0.96))`;

  const thumbLeft = 4 + value * 46; // 4px to 50px inside 82px track

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Theme gradient slider from Day to Night"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      title="Drag between Sun (Day) and Moon (Night)"
      className={`theme-slider ${dragging ? "is-dragging" : ""}`}
      style={{ background: trackBg }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") onChange(Math.min(1, +(value + 0.15).toFixed(2)));
        if (e.key === "ArrowLeft") onChange(Math.max(0, +(value - 0.15).toFixed(2)));
      }}
    >
      {/* Cute Sun Icon (left) */}
      <span
        className="theme-slider-icon sun"
        style={{ opacity: 1 - value * 0.55 }}
        aria-hidden="true"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
          <circle cx="12" cy="12" r="4.5" fill="currentColor" fillOpacity="0.25" />
          <path d="M12 2v2.2M12 19.8V22M4.93 4.93l1.56 1.56M17.51 17.51l1.56 1.56M2 12h2.2M19.8 12H22M4.93 19.07l1.56-1.56M17.51 6.49l1.56-1.56" />
        </svg>
      </span>

      {/* Cute Moon + Star Icon (right) */}
      <span
        className="theme-slider-icon moon"
        style={{ opacity: 0.45 + value * 0.55 }}
        aria-hidden="true"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" fill="currentColor" fillOpacity="0.25" />
        </svg>
      </span>

      {/* Draggable Thumb */}
      <span
        className="theme-slider-thumb"
        style={{
          transform: `translateX(${thumbLeft}px)`,
          background: value < 0.5 ? "#FFFBEB" : "#1F2029",
          borderColor: value < 0.5 ? "#F59E0B" : "rgba(255,255,255,0.28)",
          color: value < 0.5 ? "#D97706" : "#FDE68A",
        }}
      >
        {value < 0.5 ? (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="12" cy="12" r="5" />
          </svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        )}
      </span>
    </div>
  );
}
