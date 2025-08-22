"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import DashboardLayout from "@/app/components/DashboardLayout";
import PresentationList from "@/app/components/PresentationList";
import PresentationUploadForm from "@/app/components/PresentationUploadForm";
import VoiceRecorder from "@/app/components/VoiceRecorder";
import { FiPlus, FiMic, FiX } from "react-icons/fi";
import { Presentation } from "@/app/types/presentation";
import PresentationComments from "@/app/components/PresentationComments";
import { toast } from "sonner";

interface User {
  id: string;
  email: string;
  name?: string | null;
  role: string;
  department_id: number;
  region_id: number;
}

export default function SalespersonDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const [recordingPresentationId, setRecordingPresentationId] = useState<number | null>(null);
  const [isRecordingWithUpload, setIsRecordingWithUpload] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [activeTab, setActiveTab] = useState<"source" | "delivered" | "archive">("source");
  const [selectedPresentation, setSelectedPresentation] = useState<Presentation | null>(null);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [filteredCollections, setFilteredCollections] = useState<{
    archive: Presentation[], 
    delivered: Presentation[], 
    source: Presentation[]
  } | null>(null);
  const [showUploadForm, setShowUploadForm] = useState<boolean>(false);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/auth/signin");
    } else if (status === "authenticated" && session?.user?.role !== "salesperson") {
      router.push("/");
    }
  }, [status, session, router]);

  useEffect(() => {
    if (session?.user) {
      fetchPresentations();
    }
  }, [session]);

  const fetchPresentations = async () => {
    try {
      const response = await fetch("/api/presentations/salesperson");
      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage;
        try {
          const errorData = JSON.parse(errorText);
          errorMessage = errorData.error || `HTTP error! status: ${response.status}`;
        } catch {
          errorMessage = `HTTP error! status: ${response.status}`;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      if (!Array.isArray(data)) {
        throw new Error("Invalid response format: expected an array");
      }
      
      // Debug log to check if notes are coming from the API
      console.log('API Response Data:', data);
      console.log('First presentation notes:', data[0]?.notes);

      // Debug log to understand what fields are available
      console.log('Presentation item structure example:', data[0] ? Object.keys(data[0]).join(', ') : 'No presentations');
      
      const mappedData = data.map((item: any) => {
        console.log('Processing item with ID:', item.id, 'Source file:', item.source_file_name);
        return {
          id: item.id,
          presentation_id: item.presentation_id || item.id,
          // Required fields for Presentation interface
          source_file_name: item.source_file_name || '',
          source_file_path: item.source_file_path || '',
          source_upload_date: item.source_upload_date || '',
          source_uploaded_by: {
            user_id: item.source_user_id || 0,
            username: item.source_username || ''
          },
          delivered_file_name: item.delivered_file_name,
          delivered_file_path: item.delivered_file_path,
          delivered_upload_date: item.delivered_upload_date,
          delivered_by: item.delivered_user_id ? {
            user_id: item.delivered_user_id || 0,
            username: item.delivered_username || ''
          } : undefined,
          // Common fields
          expected_delivery_date: item.expected_delivery_date || '',
          timezone: item.timezone || null, // Add timezone field
          end_client: item.end_client || '', // Add end client field
          voice_note_path: item.voice_note_path || null,
          status: item.status || 'pending',
          notes: item.notes || '',
          // For backward compatibility 
          file_name: item.source_file_name || item.file_name || '',
          file_path: item.source_file_path || item.file_path || '',
          upload_date: item.source_upload_date || item.upload_date || '',
          salesperson: {
            username: session?.user?.name || '',
            email: session?.user?.email || '',
            department: item.department_name || ''
          },
          comments: item.comments || []
        };
      });

      setPresentations(mappedData);
      setError(null);
    } catch (err) {
      console.error("Error fetching presentations:", err);
      setError(err instanceof Error ? err.message : "Failed to fetch presentations");
      setPresentations([]);
    } finally {
      setLoading(false);
    }
  };

  // Removed debug logs to prevent React hook errors

  const getFilteredPresentations = () => {
    // Always recalculate filtered collections when presentations change
    // Track assigned presentations to prevent duplication
    const assignedPresentations = new Set<number>();
    
    // First, populate the archive with approved presentations
    const archivedPresentations = presentations.filter(p => {
      const status = (p.status || '').toLowerCase();
      if (status === 'approved') {
        assignedPresentations.add(p.id);
        return true;
      }
      return false;
    }).sort((a, b) => {
      const dateA = a.expected_delivery_date ? new Date(a.expected_delivery_date).getTime() : Infinity;
      const dateB = b.expected_delivery_date ? new Date(b.expected_delivery_date).getTime() : Infinity;
      return dateA - dateB; // Soonest first
    });
    
    // Next, populate delivered with delivered presentations (excluding any already assigned)
    const deliveredPresentations = presentations.filter(p => {
      if (assignedPresentations.has(p.id)) return false;
      
      const status = (p.status || '').toLowerCase();
      if (status === 'delivered' || status === 'delivered_via_email') {
        assignedPresentations.add(p.id);
        return true;
      }
      return false;
    }).sort((a, b) => {
      const dateA = a.delivered_upload_date ? new Date(a.delivered_upload_date).getTime() : 
                   (a.upload_date ? new Date(a.upload_date).getTime() : 0);
      const dateB = b.delivered_upload_date ? new Date(b.delivered_upload_date).getTime() : 
                   (b.upload_date ? new Date(b.upload_date).getTime() : 0);
      return dateB - dateA; // Newest first
    });
    
    // Finally, populate source with all remaining presentations
    const sourcePresentations = presentations.filter(p => {
      if (assignedPresentations.has(p.id)) return false;
      assignedPresentations.add(p.id);
      return true;
    }).sort((a, b) => {
      const dateA = a.expected_delivery_date ? new Date(a.expected_delivery_date).getTime() : Infinity;
      const dateB = b.expected_delivery_date ? new Date(b.expected_delivery_date).getTime() : Infinity;
      return dateA - dateB; // Soonest first
    });
    
    // Update the current filtered collections
    const currentCollections = {
      archive: archivedPresentations,
      delivered: deliveredPresentations,
      source: sourcePresentations
    };
    
    // Update state if needed
    if (JSON.stringify(currentCollections) !== JSON.stringify(filteredCollections)) {
      setFilteredCollections(currentCollections);
    }
    
    // Return the appropriate collection based on the active tab
    return currentCollections[activeTab as keyof typeof currentCollections] || [];
  };

  const handleUpload = async (formData: FormData) => {
    setUploading(true);
    setError(null);
    try {
      const file = formData.get("file");
      const expectedDeliveryDate = formData.get("expectedDeliveryDate");
      const notes = formData.get("notes");
      const timezone = formData.get("timezone"); // Get the timezone
      const endClient = formData.get("endClient"); // Get the end client

      console.log("Dashboard handleUpload: Got form values from PresentationUploadForm:", { 
        hasFile: !!file,
        expectedDeliveryDate,
        timezone,
        endClient,
        notes
      });

      if (!file || !expectedDeliveryDate) {
        throw new Error("File and expected delivery date are required");
      }

      const apiFormData = new FormData();
      apiFormData.append("file", file);
      apiFormData.append("expectedDeliveryDate", expectedDeliveryDate as string);
      
      // Add timezone and endClient fields - this was missing before
      if (timezone) {
        apiFormData.append("timezone", timezone as string);
      }
      
      if (endClient) {
        apiFormData.append("endClient", endClient as string);
      }
      
      // Add notes if provided
      if (notes) {
        apiFormData.append("notes", notes as string);
      }
      
      // Log what we're actually sending to the API
      console.log("Dashboard handleUpload: Sending to API with fields:", Array.from(apiFormData.keys()));

      // Add audio blob if exists
      if (audioBlob) {
        apiFormData.append("audio", audioBlob);
      }

      const response = await fetch("/api/presentations", {
        method: "POST",
        body: apiFormData,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Upload failed");
      }
      await fetchPresentations();
      setShowUploadForm(false);
      setAudioBlob(null);
      setIsRecordingWithUpload(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleVoiceNoteUpload = async (presentationId: number, audioBlob: Blob) => {
    const formData = new FormData();
    formData.append("audio", audioBlob);
    formData.append("presentationId", presentationId.toString());

    try {
      const response = await fetch("/api/upload/voice-note", {
        method: "POST",
        body: formData,
      });
      if (!response.ok) throw new Error("Failed to upload voice note");
      await fetchPresentations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload voice note");
    }
  };

  const handleRecordingComplete = (blob: Blob) => {
    setAudioBlob(blob);
    if (!isRecordingWithUpload) {
      setRecordingPresentationId(null);
    }
  };

  const handleViewPresentation = (presentation: Presentation) => {
    window.open(presentation.file_path, "_blank");
  };

  const handleDeletePresentation = async (presentationId: number) => {
    try {
      const response = await fetch(`/api/presentations/${presentationId}`, {
        method: 'DELETE'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete presentation');
      }

      toast.success("Presentation deleted successfully");
      await fetchPresentations();
    } catch (err) {
      console.error('Error deleting presentation:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to delete presentation');
    }
  };

  const handleApprovePresentation = async (presentationId: number) => {
    try {
      const response = await fetch('/api/presentations/approve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          presentation_id: presentationId,
          notes: 'Approved by salesperson'
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to approve presentation');
      }

      toast.success("Presentation approved successfully");
      await fetchPresentations();
    } catch (err) {
      console.error('Error approving presentation:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to approve presentation');
    }
  };

  const handleOpenComments = (presentation: Presentation) => {
    setSelectedPresentation(presentation);
    setShowCommentsModal(true);
  };

  const handleCloseComments = () => {
    setShowCommentsModal(false);
    setSelectedPresentation(null);
  };

  const handleAddComment = async (comment: string) => {
    if (!selectedPresentation || !comment.trim()) return;
    console.log('Adding comment for presentation:', selectedPresentation.id);

    try {
      // Check if this is a delivered presentation (has a delivered file) or just a source file
      const hasDeliveredFile = !!selectedPresentation.delivered_file_name;
      
      if (hasDeliveredFile) {
        // For presentations with delivered files, use the request-changes endpoint
        console.log('Using request-changes API endpoint for delivered presentation...');
        const requestChangesUrl = `/api/presentations/${selectedPresentation.id}/request-changes`;
        
        const response = await fetch(requestChangesUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            comment: comment
          }),
        });
        
        if (!response.ok) {
          const errorText = await response.text();
          console.error('Request changes failed:', response.status, errorText);
          toast.error('Failed to request changes');
          throw new Error(errorText);
        }
        
        toast.success('Change request submitted successfully');
      } else {
        // For source-only presentations, use the comments API
        console.log('Using comments API for source-only presentation...');
        const response = await fetch('/api/comments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            presentation_id: selectedPresentation.id,
            comment_text: comment,
            file_type: 'source' // Specify the file_type parameter
          }),
        });
        
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
          toast.error(errorData.error || 'Failed to add comment');
          throw new Error(errorData.error || 'Failed to add comment');
        }
        
        toast.success('Comment added successfully');
      }
      
      // Refresh the presentations list after adding comment
      await fetchPresentations();
      
      // Close the modal
      handleCloseComments();
    } catch (err) {
      console.error('Error in handleAddComment:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to process request');
    }
  };

  if (loading) return <div>Loading...</div>;

  return (
    <DashboardLayout role="salesperson">
      <div className="flex flex-col h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header Section */}
        <div className="flex-none space-y-6">
          <div className="flex justify-between items-center">
            <h1 className="text-2xl font-bold text-gray-900">My Presentations</h1>
            {activeTab === "source" && (
              <button
                onClick={() => setShowUploadForm(!showUploadForm)}
                className="flex items-center px-4 py-2 bg-[#f5a623] text-white rounded-md hover:bg-[#d48c1c] transition-colors"
              >
                <FiPlus className="w-5 h-5 mr-2" />
                Add New Presentation
              </button>
            )}
          </div>

          <div className="flex space-x-4">
            <button
              onClick={() => setActiveTab("source")}
              className={`px-4 py-2 rounded-md ${
                activeTab === "source"
                  ? "bg-[#f5a623] text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              Source Files ({filteredCollections?.source.length || 0})
            </button>
            <button
              onClick={() => setActiveTab("delivered")}
              className={`px-4 py-2 rounded-md ${
                activeTab === "delivered"
                  ? "bg-[#f5a623] text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              Delivered Files ({filteredCollections?.delivered.length || 0})
            </button>
            <button
              onClick={() => setActiveTab("archive")}
              className={`px-4 py-2 rounded-md ${
                activeTab === "archive"
                  ? "bg-[#f5a623] text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              Archive ({filteredCollections?.archive.length || 0})
            </button>
          </div>

          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative" role="alert">
              <strong className="font-bold">Error: </strong>
              <span className="block sm:inline">{error}</span>
            </div>
          )}

          {showUploadForm && activeTab === "source" && (
            <div className="bg-white p-6 rounded-lg shadow-md">
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center">
                  <h2 className="text-xl font-semibold">Upload New Presentation</h2>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => setIsRecordingWithUpload(true)}
                    className="flex items-center px-4 py-2 bg-[#f5a623] text-white rounded-md hover:bg-[#d48c1c]"
                  >
                    <FiMic className="w-5 h-5 mr-2" />
                    Record Voice Note
                  </button>
                  <button
                    onClick={() => setShowUploadForm(false)}
                    className="p-2 text-gray-500 hover:text-gray-700"
                    aria-label="Close"
                  >
                    <FiX className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <PresentationUploadForm
                onSubmit={handleUpload}
                isUploading={uploading}
                error={error}
                onUploadStart={() => setUploading(true)}
                onUploadComplete={() => {
                  setUploading(false);
                  fetchPresentations(); // Refresh the list
                }}
                onUploadError={(error) => {
                  setUploading(false);
                  setError(error);
                }}
              />
            </div>
          )}
        </div>

        {/* Presentation List Section - Takes remaining height */}
        <div className="flex-1 min-h-0 mt-6 bg-white rounded-lg shadow-md overflow-hidden flex flex-col">
          <div className="flex-none p-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">
              {activeTab === "source" ? "Source Files" : 
               activeTab === "delivered" ? "Delivered Files" : "Archived Files"}
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              {activeTab === "source" 
                ? "Source files sorted by nearest expected delivery date"
                : activeTab === "delivered"
                ? "Delivered files sorted by delivery date"
                : "Archived presentations no longer in active workflow"}
            </p>
          </div>
          <div className="flex-1 overflow-auto">
            <PresentationList
              presentations={getFilteredPresentations()}
              showUserInfo={false}
              onViewPresentation={handleViewPresentation}
              isSalesperson={true}
              onApprove={handleApprovePresentation}
              onDelete={handleDeletePresentation}
              onRequestChanges={async (presentationId, comment) => {
                console.log('Request changes called for presentation:', presentationId);
                const presentation = presentations.find(p => p.id === presentationId);
                
                if (presentation) {
                  // If comment is provided directly, add it
                  if (comment && comment.trim() !== '') {
                    setSelectedPresentation(presentation);
                    await handleAddComment(comment);
                    return Promise.resolve();
                  } else {
                    // Otherwise just open the comments modal
                    handleOpenComments(presentation);
                    return Promise.resolve();
                  }
                }
                
                return Promise.resolve();
              }}
            />
          </div>
        </div>

        {(recordingPresentationId || isRecordingWithUpload) && activeTab === "source" && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white p-6 rounded-lg shadow-lg max-w-md w-full">
              <h3 className="text-lg font-semibold mb-4">
                {isRecordingWithUpload
                  ? "Record Voice Note for New Presentation"
                  : "Record Voice Note"}
              </h3>
              <VoiceRecorder
                presentationId={recordingPresentationId || 0}
                onRecordingComplete={handleRecordingComplete}
                onCancel={() => {
                  setRecordingPresentationId(null);
                  setIsRecordingWithUpload(false);
                }}
              />
            </div>
          </div>
        )}

        {showCommentsModal && selectedPresentation && (
          <PresentationComments
            presentation={selectedPresentation}
            onClose={handleCloseComments}
            onAddComment={handleAddComment}
          />
        )}
      </div>
    </DashboardLayout>
  );
}