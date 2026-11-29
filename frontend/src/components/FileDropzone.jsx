import React, { useRef, useState } from "react";

export default function FileDropzone({
  accept,
  file,
  onFileSelect,
  title = "Drag & drop your file here, or click to browse",
  hint = "",
  disabled = false,
  loading = false,
  loadingText = "Processing...",
}) {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
    if (disabled || loading) return;
    const dropped = e.dataTransfer?.files?.[0];
    if (dropped) onFileSelect(dropped);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      className={`file-dropzone ${dragOver ? "is-dragover" : ""} ${file ? "has-file" : ""} ${disabled ? "is-disabled" : ""}`}
      onClick={() => !disabled && !loading && inputRef.current?.click()}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !disabled && !loading) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!disabled && !loading) setDragOver(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOver(false);
      }}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        style={{ display: "none" }}
        disabled={disabled || loading}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) onFileSelect(picked);
        }}
      />

      {loading ? (
        <div className="file-dropzone-inner">
          <span className="ai-spinner ai-spinner-lg" />
          <div className="dropzone-title">{loadingText}</div>
        </div>
      ) : (
        <div className="file-dropzone-inner">
          <div className="file-dropzone-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
          </div>
          {file ? (
            <>
              <div className="dropzone-title" style={{ color: "var(--teal)" }}>
                ✓ {file.name}
              </div>
              <div className="dropzone-hint">
                {(file.size / 1024).toFixed(1)} KB · Drag another file or click to replace
              </div>
            </>
          ) : (
            <>
              <div className="dropzone-title">{title}</div>
              {hint && <div className="dropzone-hint">{hint}</div>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
