import React, { useEffect, useState } from "react";
import FileDropzone from "./FileDropzone";

export default function ResumeCard({ profile, onUpload, onSaveProfile }) {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    total_experience_years: 0,
    notice_period: "Immediate Joiner",
    target_roles: "AIML Engineer, AI/GenAI Engineer, SDE",
    skills: "",
  });

  useEffect(() => {
    if (!profile) return;
    setForm({
      full_name: profile.full_name || "",
      email: profile.email || "",
      phone: profile.phone || "",
      total_experience_years: profile.total_experience_years ?? 0,
      notice_period: profile.notice_period || "Immediate Joiner",
      target_roles: (profile.target_roles || []).join(", "),
      skills: (profile.skills || []).join(", "),
    });
  }, [profile]);

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    try {
      await onUpload(file);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    await onSaveProfile({
      full_name: form.full_name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      total_experience_years: parseFloat(form.total_experience_years || "0"),
      notice_period: form.notice_period.trim(),
      target_roles: form.target_roles
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      skills: form.skills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2>Candidate Resume &amp; Profile</h2>
        <span className="badge badge-info">
          {profile?.resume_filename || "No resume uploaded"}
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 18 }}>
        <FileDropzone
          accept=".pdf,.docx,.doc"
          file={file}
          onFileSelect={setFile}
          loading={uploading}
          loadingText="Parsing resume with AI..."
          title="Drag & drop your PDF or DOCX resume here, or click to browse"
          hint={
            profile?.resume_filename
              ? `Current resume: ${profile.resume_filename}`
              : "Recommended: 1–2 page PDF resume"
          }
        />
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleUpload}
            disabled={!file || uploading}
          >
            {uploading ? "Parsing..." : "Upload & Parse Resume"}
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="profile-form">
        <div className="form-grid">
          <label>
            Full Name
            <input
              type="text"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              placeholder="Your Name"
            />
          </label>
          <label>
            Email
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="you@example.com"
            />
          </label>
          <label>
            Phone
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+91 ..."
            />
          </label>
          <label>
            Total Experience (Years)
            <input
              type="number"
              step="0.5"
              min="0"
              value={form.total_experience_years}
              onChange={(e) =>
                setForm({ ...form, total_experience_years: e.target.value })
              }
            />
          </label>
          <label>
            Notice Period / Availability
            <input
              type="text"
              value={form.notice_period}
              onChange={(e) => setForm({ ...form, notice_period: e.target.value })}
            />
          </label>
          <label>
            Target Roles (comma-separated)
            <input
              type="text"
              value={form.target_roles}
              onChange={(e) => setForm({ ...form, target_roles: e.target.value })}
            />
          </label>
        </div>
        <label>
          Key Skills (comma-separated)
          <input
            type="text"
            value={form.skills}
            onChange={(e) => setForm({ ...form, skills: e.target.value })}
            placeholder="Python, PyTorch, LangGraph, RAG, FastAPI..."
          />
        </label>
        <div className="form-actions">
          <button type="submit" className="btn btn-secondary">
            Save Profile Tweaks
          </button>
        </div>
      </form>
    </div>
  );
}
