import React, { useEffect, useState } from "react";

export default function DraftModal({ lead, onClose, onSave }) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  useEffect(() => {
    if (lead) {
      setSubject(lead.draft_subject || "");
      setBody(lead.draft_body || "");
    }
  }, [lead]);

  if (!lead) return null;

  return (
    <div className="modal">
      <div className="modal-content">
        <div className="modal-header">
          <h3>
            Draft for {lead.hr_name} ({lead.company_name})
          </h3>
          <button type="button" className="close-btn" onClick={onClose}>
            &times;
          </button>
        </div>
        <div className="modal-body">
          <label>
            Subject
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>
          <label>
            Email Body
            <textarea
              rows={12}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSave(lead.id, subject, body)}
          >
            Save Draft
          </button>
        </div>
      </div>
    </div>
  );
}
