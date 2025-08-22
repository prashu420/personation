"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import DashboardLayout from "@/app/components/DashboardLayout";
import PresentationList from "@/app/components/PresentationList";
import PresentationUploadForm from "@/app/components/PresentationUploadForm";
import VoiceRecorder from "@/app/components/VoiceRecorder";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Presentation } from "@/app/types/presentation";
import PresentationComments from "@/app/components/PresentationComments";
import { toast } from "sonner";
import { FiMic, FiX } from "react-icons/fi";

interface SubAdminInfo {
  region_name: string;
  department_name: string;
}

export default function SubAdminDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("source");
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subAdminInfo, setSubAdminInfo] = useState<SubAdminInfo | null>(null);
  const [selectedPresentation, setSelectedPresentation] = useState<Presentation | null>(null);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [isRecordingWithUpload, setIsRecordingWithUpload] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [recordingPresentationId, setRecordingPresentationId] = useState<number | null>(null);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [loadingTeamMembers, setLoadingTeamMembers] = useState(false);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/auth/signin");
    } else if (status === "authenticated" && session?.user?.role !== "sub_admin") {
      router.push("/unauthorized");
    }
  }, [status, session, router]);

  const fetchSubAdminInfo = async () => {
    try {
      const response = await fetch("/api/users/info");
      if (!response.ok) {
        throw new Error("Failed to fetch user info");
      }
      const data = await response.json();
      setSubAdminInfo(data);
    } catch (err) {
      console.error("Error fetching user info:", err);
    }
  };

  const fetchTeamMembers = async () => {
    try {
      setLoadingTeamMembers(true);
      const response = await fetch('/api/users/team-members');
      if (!response.ok) throw new Error('Failed to fetch team members');

      const data = await response.json();
      setTeamMembers(data);
    } catch (error) {
      console.error('Error fetching team members:', error);
      toast.error('Failed to fetch team members');
    } finally {
      setLoadingTeamMembers(false);
    }
  };

  const fetchPresentations = async () => {
    try {
      setLoading(true);
      const response = await fetch("/api/presentations/sub-admin");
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

      // Map the response data to match the Presentation type with unified schema fields
      const mappedData = data.map((item: any) => ({
        id: item.id,
        presentation_id: item.id,
        // Original file fields
        file_name: item.file_name || item.source_file_name,  // Keeping for backward compatibility
        file_path: item.file_path || item.source_file_path,  // Keeping for backward compatibility
        // Unified schema fields
        source_file_name: item.source_file_name || item.file_name,
        source_file_path: item.source_file_path || item.file_path,
        source_upload_date: item.source_upload_date || item.upload_date,
        source_uploaded_by: {
          user_id: item.source_user_id || 0,
          username: item.source_username || ''
        },
        // Delivered file fields
        delivered_file_name: item.delivered_file_name || null,
        delivered_file_path: item.delivered_file_path || null,
        delivered_upload_date: item.delivered_upload_date || null,
        delivered_by: item.delivered_user_id ? {
          user_id: item.delivered_user_id || 0,
          username: item.delivered_username || ''
        } : undefined,
        // Common fields
        expected_delivery_date: item.expected_delivery_date,
        timezone: item.timezone || null, // Add timezone field
        end_client: item.end_client || null, // Add end_client field
        voice_note_path: item.voice_note_path,
        upload_date: item.upload_date || item.source_upload_date,  // Keeping for backward compatibility
        type: item.type || 'original',  // Default to original if not specified
        status: item.status || 'pending',
        notes: item.notes || '',
        comments: item.comments || [],
        salesperson: {
          username: item.salesperson?.username || '',
          email: item.salesperson?.email || '',
          department: item.salesperson?.department || ''
        }
      }));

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

  useEffect(() => {
    if (session?.user) {
      fetchSubAdminInfo();
      fetchPresentations();
      fetchTeamMembers();
    }
  }, [session]);

  const handleApprovePresentation = async (presentationId: number) => {
    try {
      const response = await fetch('/api/presentations/approve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          presentation_id: presentationId,
          notes: 'Approved by sub admin'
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

  const handleUploadPresentation = async (formData: FormData) => {
    try {
      setIsUploading(true);
      setUploadError(null);
      
      // Add audio blob if it exists
      if (audioBlob) {
        formData.append("audio", audioBlob);
      }
      
      const response = await fetch("/api/presentations", {
        method: "POST",
        body: formData,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to upload presentation");
      }
      
      await fetchPresentations();
      toast.success("Presentation uploaded successfully");
      
      // Reset audio recording state
      setAudioBlob(null);
      setIsRecordingWithUpload(false);
      setShowUploadForm(false);
    } catch (error) {
      console.error("Error uploading presentation:", error);
      setUploadError(error instanceof Error ? error.message : "Failed to upload presentation");
      toast.error("Failed to upload presentation");
    } finally {
      setIsUploading(false);
    }
  };
  
  const handleRecordingComplete = (blob: Blob) => {
    setAudioBlob(blob);
    // If recording for existing presentation, upload the voice note
    if (!isRecordingWithUpload && recordingPresentationId) {
      handleVoiceNoteUpload(recordingPresentationId, blob);
      setRecordingPresentationId(null);
    } else {
      // For new presentation, keep the blob for form submission
      setAudioBlob(blob);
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
      toast.success("Voice note uploaded successfully");
    } catch (err) {
      console.error("Error uploading voice note:", err);
      toast.error("Failed to upload voice note");
    }
  };

  const handleAddComment = async (comment: string) => {
    if (!selectedPresentation) return;

    try {
      const response = await fetch('/api/comments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          presentation_id: selectedPresentation.presentation_id,
          comment_text: comment,
          file_type: selectedPresentation.delivered_file_name ? 'delivered' : 'source'
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to add comment');
      }

      toast.success("Comment added successfully");
      
      // Fetch updated presentations
      await fetchPresentations();
      
      // Close the comments modal after successful comment
      setShowCommentsModal(false);
      setSelectedPresentation(null);
      
      return response.json();
    } catch (err) {
      console.error('Error adding comment:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to add comment');
      throw err;
    }
  };

  if (status === "loading" || loading) {
    return (
      <DashboardLayout role="sub_admin">
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-gray-900"></div>
        </div>
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout role="sub_admin">
        <div className="flex items-center justify-center h-full">
          <div className="text-red-500">{error}</div>
        </div>
      </DashboardLayout>
    );
  }

  const mapPresentation = (p: Presentation) => ({
    ...p,
    presentation_id: p.id
  });

  // Create presentation ID sets to track assignments and avoid duplicates
  const assignedPresentations = new Set();
  
  // First assign presentations to archives (only those with status = 'Approved')
  const archivedPresentations = presentations
    .filter(p => {
      const status = (p.status || '').toLowerCase();
      if (status === 'approved') {
        assignedPresentations.add(p.id);
        return true;
      }
      return false;
    })
    .sort((a, b) => {
      // Sort by expected delivery date if available
      const dateA = a.expected_delivery_date ? new Date(a.expected_delivery_date).getTime() : 
                   (a.upload_date ? new Date(a.upload_date).getTime() : 0);
      const dateB = b.expected_delivery_date ? new Date(b.expected_delivery_date).getTime() : 
                   (b.upload_date ? new Date(b.upload_date).getTime() : 0);
      return dateB - dateA; // Most recent first
    });

  // Then assign delivered presentations (only those with status = 'Delivered')
  const deliveredPresentations = presentations
    .filter(p => {
      // Skip if already assigned
      if (assignedPresentations.has(p.id)) {
        return false;
      }
      
      // Include presentations with status 'delivered' or 'delivered_via_email'
      const status = (p.status || '').toLowerCase();
      if (status === 'delivered' || status === 'delivered_via_email') {
        assignedPresentations.add(p.id);
        return true;
      }
      
      return false;
    })
    .sort((a, b) => {
      const dateA = a.delivered_upload_date ? new Date(a.delivered_upload_date).getTime() : 
                   (a.upload_date ? new Date(a.upload_date).getTime() : 0);
      const dateB = b.delivered_upload_date ? new Date(b.delivered_upload_date).getTime() : 
                   (b.upload_date ? new Date(b.upload_date).getTime() : 0);
      return dateB - dateA; // Newest first
    })
    .map(mapPresentation);
  
  // Finally assign source presentations (all remaining presentations)
  const sourcePresentations = presentations
    .filter(p => {
      // Skip if already assigned
      if (assignedPresentations.has(p.id)) {
        return false;
      }
      
      // All other presentations go to source (including 'Changes Requested')
      assignedPresentations.add(p.id);
      return true;
    })
    .sort((a, b) => {
      const dateA = a.expected_delivery_date ? new Date(a.expected_delivery_date).getTime() : Infinity;
      const dateB = b.expected_delivery_date ? new Date(b.expected_delivery_date).getTime() : Infinity;
      return dateA - dateB; // Soonest first
    })
    .map(mapPresentation);

  return (
    <DashboardLayout role="sub_admin">
      <div className="p-6">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold mb-2">Sub Admin Dashboard</h1>
          
          {/* Button to toggle upload form */}
          {!showUploadForm ? (
            <button
              onClick={() => setShowUploadForm(true)}
              className="mb-4 mt-4 flex items-center px-4 py-2 bg-[#f5a623] text-white rounded-md hover:bg-[#d48c1c]"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clipRule="evenodd" />
              </svg>
              Create New Presentation
            </button>
          ) : (
            /* Add presentation upload form */
            <div className="mb-6 mt-4 bg-white p-6 rounded-lg shadow-md">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold">Create New Presentation</h2>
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
                    className="text-gray-500 hover:text-gray-700"
                  >
                    <FiX className="h-6 w-6" />
                  </button>
                </div>
              </div>
              <PresentationUploadForm
                onSubmit={handleUploadPresentation}
                isUploading={isUploading}
                error={uploadError}
                onUploadStart={() => setIsUploading(true)}
                onUploadComplete={() => {
                  setIsUploading(false);
                  fetchPresentations(); // Refresh the list
                }}
                onUploadError={(error) => {
                  setIsUploading(false);
                  setUploadError(error);
                }}
              />
            </div>
          )}
          {subAdminInfo && (
            <div className="bg-white rounded-lg shadow p-4 border border-gray-200">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Region</h3>
                  <p className="text-lg font-semibold text-gray-900">{subAdminInfo.region_name}</p>
                </div>
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Department</h3>
                  <p className="text-lg font-semibold text-gray-900">{subAdminInfo.department_name}</p>
                </div>
              </div>
            </div>
          )}
        </div>
        
        <Tabs defaultValue="source" className="w-full" onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="source">Source Files ({sourcePresentations.length})</TabsTrigger>
            <TabsTrigger value="delivered">Delivered Files ({deliveredPresentations.length})</TabsTrigger>
            <TabsTrigger value="archive">Archive</TabsTrigger>
            <TabsTrigger value="team">Team Members ({teamMembers.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="source">
            {sourcePresentations.length === 0 ? (
              <div className="text-center py-4">No source presentations found</div>
            ) : (
              <PresentationList
                presentations={sourcePresentations}
                showUserInfo={true}
                isSubAdmin={true}
                onViewPresentation={(presentation) => {
                  const fileUrl = `${window.location.origin}${presentation.file_path}`;
                  window.open(fileUrl, "_blank");
                }}
                onRecordVoiceNote={(presentationId) => {
                  setRecordingPresentationId(presentationId);
                  setIsRecordingWithUpload(false);
                }}
                onApprove={handleApprovePresentation}
                onRequestChanges={async (presentationId, comment) => {
                  const presentation = presentations.find(p => p.presentation_id === presentationId);
                  if (presentation) {
                    handleOpenComments(presentation);
                  }
                  return Promise.resolve();
                }}
              />
            )}
          </TabsContent>

          <TabsContent value="delivered">
            {deliveredPresentations.length === 0 ? (
              <div className="text-center py-4">No delivered presentations found</div>
            ) : (
              <PresentationList
                presentations={deliveredPresentations}
                showUserInfo={true}
                isSubAdmin={true}
                onViewPresentation={(presentation) => {
                  const fileUrl = `${window.location.origin}${presentation.file_path}`;
                  window.open(fileUrl, "_blank");
                }}
                onRecordVoiceNote={(presentationId) => {
                  setRecordingPresentationId(presentationId);
                  setIsRecordingWithUpload(false);
                }}
                onApprove={handleApprovePresentation}
                onRequestChanges={async (presentationId, comment) => {
                  const presentation = presentations.find(p => p.presentation_id === presentationId);
                  if (presentation) {
                    handleOpenComments(presentation);
                  }
                  return Promise.resolve();
                }}
              />
            )}
          </TabsContent>

          <TabsContent value="archive">
            {archivedPresentations.length === 0 ? (
              <div className="text-center py-4">No archived presentations found</div>
            ) : (
              <PresentationList
                presentations={archivedPresentations}
                showUserInfo={true}
                isSubAdmin={true}
                onViewPresentation={(presentation) => {
                  // Use appropriate file path based on what's available
                  const fileUrl = `${window.location.origin}${
                    presentation.delivered_file_path || presentation.source_file_path || presentation.file_path
                  }`;
                  window.open(fileUrl, "_blank");
                }}
              />
            )}
          </TabsContent>

          <TabsContent value="team">
            {loadingTeamMembers ? (
              <div className="text-center py-4">Loading team members...</div>
            ) : teamMembers.length === 0 ? (
              <div className="text-center py-4">No team members found in your department and region</div>
            ) : (
              <div className="w-full">
                <div className="bg-white rounded-lg shadow overflow-hidden">
                  <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-medium text-gray-900">Department & Regional Team Members</h3>
                    <p className="text-sm text-gray-600">All team members in your department and region</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Region</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {teamMembers.map((member) => (
                          <tr key={member.user_id} className="hover:bg-gray-50">
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                              {member.username}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {member.email}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                                member.role === 'salesperson' ? 'bg-blue-100 text-blue-800' :
                                member.role === 'admin' ? 'bg-purple-100 text-purple-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {member.role === 'salesperson' ? 'Team Member' :
                                 member.role === 'admin' ? 'Regional Head' : member.role}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {member.region_name || 'N/A'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                                member.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                              }`}>
                                {member.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Add the Comments Modal */}
      {showCommentsModal && selectedPresentation && (
        <PresentationComments
          presentation={selectedPresentation}
          onClose={handleCloseComments}
          onAddComment={handleAddComment}
        />
      )}

      {/* Voice recording modal */}
      {(recordingPresentationId || isRecordingWithUpload) && (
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
    </DashboardLayout>
  );
} 