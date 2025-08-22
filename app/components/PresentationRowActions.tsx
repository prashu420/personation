import { Presentation } from "../types/presentation";
import { useSession } from "next-auth/react";
import { useState } from "react";

interface PresentationRowActionsProps {
  presentation: Presentation;
  onAction: (action: string, presentationId: number, comment?: string) => Promise<void> | void;
  onRefresh?: () => void; // Add this prop to trigger refresh after comment
}

export default function PresentationRowActions({
  presentation,
  onAction,
  onRefresh,
}: PresentationRowActionsProps) {
  const { data: session } = useSession();
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);
  
  // Debug info to verify presentation object structure
  console.log("PresentationRowActions rendering:", { 
    presentation_id: presentation.presentation_id,
    status: presentation.status,
    role: session?.user?.role 
  });

  // Salesperson: Approve/Request Changes only for delivered, delivered_via_email, or changes_requested files
  if (
    session?.user?.role === "salesperson" &&
    (presentation.status === "delivered" || presentation.status === "delivered_via_email" || presentation.status === "changes_requested")
  ) {
    return (
      <div>
        <div className="flex gap-2 mb-2">
          <button
            onClick={async () => {
              setLoading(true);
              await onAction("approve", presentation.presentation_id);
              setLoading(false);
              onRefresh && onRefresh();
            }}
            className="btn btn-success"
            disabled={loading}
          >
            Approve
          </button>
          <button
            onClick={async () => {
              if (comment.trim()) {
                setLoading(true);
                await onAction("request-changes", presentation.presentation_id, comment);
                setComment("");
                setLoading(false);
                onRefresh && onRefresh();
              }
            }}
            className={`btn btn-warning ${!comment.trim() ? "opacity-50 cursor-not-allowed" : ""}`}
            disabled={loading || !comment.trim()}
          >
            Request Changes
          </button>
        </div>
        <textarea
          value={comment}
          onChange={e => setComment(e.target.value)}
          placeholder="Leave a comment (required for request changes)"
          className="w-full border rounded p-3 text-sm"
          rows={3}
        />
        <CommentsList comments={presentation.comments || []} />
      </div>
    );
  }

  // Admin/Sub-Admin: Approve/Request Changes for pending/delivered/delivered_via_email/changes_requested, always allow comment
  if (
    (session?.user?.role === "admin" || session?.user?.role === "sub_admin") &&
    (presentation.status === "pending" || presentation.status === "delivered" || presentation.status === "delivered_via_email" || presentation.status === "changes_requested")
  ) {
    return (
      <div>
        <div className="flex gap-2 mb-2">
          <button
            onClick={async () => {
              setLoading(true);
              await onAction("approve", presentation.presentation_id);
              setLoading(false);
              onRefresh && onRefresh();
            }}
            className="btn btn-success"
            disabled={loading}
          >
            Approve
          </button>
          <button
            onClick={async () => {
              if (comment.trim()) {
                setLoading(true);
                await onAction("request-changes", presentation.presentation_id, comment);
                setComment("");
                setLoading(false);
                onRefresh && onRefresh();
              }
            }}
            className={`btn btn-warning ${!comment.trim() ? "opacity-50 cursor-not-allowed" : ""}`}
            disabled={loading || !comment.trim()}
          >
            Request Changes
          </button>
        </div>
        <textarea
          value={comment}
          onChange={e => setComment(e.target.value)}
          placeholder="Leave a comment (required for request changes)"
          className="w-full border rounded p-3 text-sm"
          rows={3}
        />
        <CommentsList comments={presentation.comments || []} />
      </div>
    );
  }

  // All roles: allow adding a comment and show comments
  return (
    <div>
      <CommentBox presentationId={presentation.presentation_id} hasDeliveredFile={!!presentation.delivered_file_name || presentation.status === 'delivered_via_email'} onRefresh={onRefresh} />
      <CommentsList comments={presentation.comments || []} />
    </div>
  );
}

// Helper to post a comment
function CommentBox({ presentationId, hasDeliveredFile, onRefresh }: { presentationId: number; hasDeliveredFile: boolean; onRefresh?: () => void }) {
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);

  const submitComment = async () => {
    if (!comment.trim()) return;
    setLoading(true);
    try {
      console.log("Submitting comment:", { presentation_id: presentationId, comment_text: comment });
      const response = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          presentation_id: presentationId,
          comment_text: comment,
          file_type: hasDeliveredFile ? 'delivered' : 'source'
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.text();
        console.error("Failed to post comment:", errorData);
        alert("Failed to post comment. Please try again.");
      } else {
        const result = await response.json();
        console.log("Comment posted successfully:", result);
        setComment("");
        onRefresh && onRefresh();
      }
    } catch (error) {
      console.error("Error posting comment:", error);
      alert("An error occurred while posting your comment");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex gap-2 my-2">
      <textarea
        value={comment}
        onChange={e => setComment(e.target.value)}
        placeholder="Add a comment"
        className="flex-1 border rounded p-3 text-sm"
        rows={2}
      />
      <button
        onClick={submitComment}
        disabled={loading || !comment.trim()}
        className={`btn btn-primary ${!comment.trim() ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        Post
      </button>
    </div>
  );
}

// Helper to show comments
function CommentsList({ comments }: { comments: any[] }) {
  if (!comments.length) return null;
  return (
    <div className="mt-2 border-t pt-2">
      <div className="font-semibold text-xs mb-1">Comments:</div>
      {comments.map(c => (
        <div key={c.comment_id} className="text-xs mb-1">
          <span className="font-bold">{c.username}:</span> {c.comment_text}{" "}
          <span className="text-gray-400">({new Date(c.created_at).toLocaleString()})</span>
        </div>
      ))}
    </div>
  );
}
