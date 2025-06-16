import { useState, useEffect } from 'react';
import { Presentation } from '../types/presentation';

interface Comment {
  comment_id: number;
  user_id: number;
  presentation_id: number;
  comment_text: string;
  created_at: string;
  username: string;
  email: string;
  role: string;
}

interface PresentationCommentsProps {
  presentation: Presentation;
  onClose: () => void;
  onAddComment: (comment: string) => Promise<void>;
}

export default function PresentationComments({ 
  presentation, 
  onClose,
  onAddComment 
}: PresentationCommentsProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newComment, setNewComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const fetchComments = async () => {
      setIsLoading(true);
      setError(null);
      
      try {
        const response = await fetch(`/api/comments?presentation_id=${presentation.presentation_id}`);
        
        if (!response.ok) {
          throw new Error('Failed to fetch comments');
        }
        
        const data = await response.json();
        setComments(data.comments || []);
      } catch (err) {
        console.error('Error fetching comments:', err);
        setError('Failed to load comments. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchComments();
  }, [presentation.presentation_id]);

  const handleSubmitComment = async () => {
    if (!newComment.trim()) return;
    
    setIsSubmitting(true);
    setError(null);
    
    try {
      // Try to add the comment directly to skip the intermediate step
      const response = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          presentation_id: presentation.presentation_id,
          comment_text: newComment,
          file_type: 'delivered' // Required by the database schema
        })
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API error: ${errorText}`);
      }
      
      // Refresh comments after adding
      const getResponse = await fetch(`/api/comments?presentation_id=${presentation.presentation_id}`);
      
      if (!getResponse.ok) {
        throw new Error('Failed to fetch updated comments');
      }
      
      const data = await getResponse.json();
      setComments(data.comments || []);
      setNewComment('');
    } catch (err) {
      console.error('Error adding comment:', err);
      setError('Failed to add comment. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'super_admin':
        return 'bg-purple-100 text-purple-800';
      case 'admin':
        return 'bg-blue-100 text-blue-800';
      case 'sub_admin':
        return 'bg-green-100 text-green-800';
      case 'salesperson':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-75 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 max-w-2xl w-full max-h-[80vh] flex flex-col">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold text-gray-900">
            Comments for {presentation.file_name}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
          >
            <svg className="w-6 h-6" fill="none" strokeWidth="1.5" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        {/* Collapsible Notes Section */}
        <details className="mb-3 bg-gray-50 border rounded">
          <summary className="p-2 font-medium text-gray-700 cursor-pointer hover:bg-gray-100">
            Presentation Notes
          </summary>
          <div className="p-3 border-t">
            {/* Text Notes - Compact */}
            {presentation.notes && (
              <div className="mb-2">
                <h4 className="text-sm font-medium text-gray-700">Text Notes:</h4>
                <p className="whitespace-pre-wrap text-gray-700 text-sm bg-white p-2 rounded border">{presentation.notes}</p>
              </div>
            )}
            
            {/* Audio Notes - Compact */}
            {presentation.voice_note_path && (
              <div>
                <h4 className="text-sm font-medium text-gray-700">Audio Notes:</h4>
                <audio className="w-full h-8" controls src={presentation.voice_note_path?.startsWith('/') ? presentation.voice_note_path : `/${presentation.voice_note_path}`}>
                  Your browser does not support the audio element.
                </audio>
              </div>
            )}
          </div>
        </details>
        
        <h3 className="text-lg font-medium text-gray-900 mb-2">Comments</h3>
        <div className="mb-4 flex-grow overflow-y-auto">
          {isLoading ? (
            <div className="flex justify-center items-center h-40">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
            </div>
          ) : error ? (
            <div className="bg-red-50 text-red-700 p-4 rounded-md">
              {error}
            </div>
          ) : comments.length === 0 ? (
            <div className="text-center text-gray-500 py-10">
              No comments yet.
            </div>
          ) : (
            <div className="space-y-4">
              {comments.map((comment) => (
                <div key={comment.comment_id} className="border rounded-lg p-4 bg-gray-50">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <span className="font-medium text-gray-900">{comment.username}</span>
                      <span className={`ml-2 px-2 py-0.5 text-xs rounded-full ${getRoleBadgeColor(comment.role)}`}>
                        {comment.role.replace('_', ' ')}
                      </span>
                    </div>
                    <span className="text-sm text-gray-500">
                      {new Date(comment.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-gray-700 whitespace-pre-wrap">{comment.comment_text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
        
        <div className="border-t pt-2">
          <div className="flex items-center gap-2">
            <textarea
              className="flex-grow p-1 border border-gray-300 rounded-md text-sm"
              rows={1}
              placeholder="Add a comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              disabled={isSubmitting}
            ></textarea>
            <button
              onClick={handleSubmitComment}
              disabled={!newComment.trim() || isSubmitting}
              className="px-3 py-1 bg-blue-600 text-white rounded-md disabled:opacity-50 whitespace-nowrap text-sm"
            >
              {isSubmitting ? 'Sending...' : 'Add'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}