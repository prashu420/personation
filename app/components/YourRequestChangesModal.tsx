import React, { useState } from "react";
import { Presentation } from "../types/presentation";

interface RequestChangesModalProps {
  presentation: Presentation;
  onClose: () => void;
  refreshPresentations: () => Promise<void>;
}

const RequestChangesModal = ({
  presentation,
  onClose,
  refreshPresentations,
}: RequestChangesModalProps) => {
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!comment.trim()) return;
    setLoading(true);
    console.log("Submitting comment for presentation:", presentation.presentation_id);
    try {
      // POST to /api/presentations/[presentation_id]/request-changes to update status and save comment
      const statusRes = await fetch(
        `/api/presentations/${presentation.presentation_id}/request-changes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ comment }),
        }
      );
      if (!statusRes.ok) {
        const err = await statusRes.json();
        console.error("Status API error:", err);
        alert("Failed to update status: " + (err.error || "Unknown error"));
        setLoading(false);
        return;
      }
      // 3. Refresh dashboard data
      await refreshPresentations();
      // 4. Close modal
      setLoading(false);
      onClose();
    } catch (err) {
      console.error("Submit error:", err);
      alert("An error occurred. See console for details.");
      setLoading(false);
    }
  };

  return (
    <div className="modal">
      <div className="modal-content">
        <h2>Request Changes</h2>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Enter your comment"
        />
        <button onClick={handleSubmit} disabled={loading}>
          {loading ? "Submitting..." : "Submit"}
        </button>
        <button onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
};

export default RequestChangesModal;