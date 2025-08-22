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
import { FiMic, FiX } from "react-icons/fi";
import PresentationComments from "@/app/components/PresentationComments";
import { toast } from "sonner";

export default function AdminDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("source");
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
    } else if (status === "authenticated" && session?.user?.role !== "admin") {
      router.push("/unauthorized");
    }
  }, [status, session, router]);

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
      const response = await fetch('/api/presentations');
      if (!response.ok) throw new Error('Failed to fetch presentations');

      const data = await response.json();
      if (!Array.isArray(data)) {
        throw new Error("Invalid response format: expected an array");
      }
      
      console.log('API response data count:', data.length);
      
      // First pass: deduplicate by presentation_id
      const uniquePresentationsMap = new Map();
      
      for (const item of data) {
        const id = item.presentation_id;
        if (!uniquePresentationsMap.has(id)) {
          uniquePresentationsMap.set(id, item);
        }
      }
      
      // Second pass: deduplicate by file name and end client combo for delivered files
      // This ensures we don't get duplicate entries for the same actual presentation
      const finalPresentations: any[] = [];
      const seenCombos = new Set<string>();
      
      Array.from(uniquePresentationsMap.values()).forEach(item => {
        // For delivered files, create a unique signature
        if ((item.status || '').toLowerCase() === 'delivered') {
          const fileName = item.delivered_file_name || item.source_file_name || '';
          const endClient = item.end_client || '';
          const combo = `${fileName}_${endClient}`;
          
          if (!seenCombos.has(combo)) {
            seenCombos.add(combo);
            finalPresentations.push(item);
          } else {
            console.log(`Skipping duplicate presentation: ${combo}`);
          }
        } else {
          // For non-delivered files, just include them
          finalPresentations.push(item);
        }
      });
      
      console.log(`Double-deduplicated presentations: ${data.length} original -> ${uniquePresentationsMap.size} -> ${finalPresentations.length} final`);
      
      // Map the deduplicated data to match our schema
      const mappedData = finalPresentations.map((item: any) => {
        return {
          id: item.presentation_id, // Use presentation_id as the unique identifier
          presentation_id: item.presentation_id,
          // Unified schema fields
          source_file_name: item.source_file_name,
          source_file_path: item.source_file_path,
          source_upload_date: item.source_upload_date || item.upload_date,
          source_uploaded_by: item.source_uploaded_by,
          // Delivered file fields
          delivered_file_name: item.delivered_file_name,
          delivered_file_path: item.delivered_file_path,
          delivered_upload_date: item.delivered_upload_date,
          delivered_by: item.delivered_by,
          // Common fields
          expected_delivery_date: item.expected_delivery_date,
          timezone: item.timezone,  // Include timezone field
          end_client: item.end_client,  // Include end_client field
          voice_note_path: item.voice_note_path,
          status: item.status || 'pending',
          notes: item.notes,
          comments: item.comments || [],
          salesperson: {
            username: item.salesperson?.username || '',
            email: item.salesperson?.email || '',
            department: item.salesperson?.department || '',
            region: item.salesperson?.region || ''
          },
          // Legacy fields for backward compatibility
          file_name: item.source_file_name,
          file_path: item.source_file_path,
          upload_date: item.source_upload_date || item.upload_date,
          type: item.type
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

  useEffect(() => {
    if (session?.user) {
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
          notes: 'Approved by admin'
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
      
      // Add audio blob to form data if a voice note was recorded
      if (audioBlob) {
        formData.append('audio', audioBlob, 'voice_note.mp3');
        console.log('Added voice note to form data');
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
      
      // Reset form and voice note state
      setShowUploadForm(false);
      setAudioBlob(null);
    } catch (error) {
      console.error("Error uploading presentation:", error);
      setUploadError(error instanceof Error ? error.message : "Failed to upload presentation");
      toast.error("Failed to upload presentation");
    } finally {
      setIsUploading(false);
    }
  };
  
  
  const handleRecordingComplete = async (audioBlob: Blob) => {
    setAudioBlob(audioBlob);
    
    // If this is for a specific presentation
    if (recordingPresentationId) {
      await handleVoiceNoteUpload(recordingPresentationId, audioBlob);
      setRecordingPresentationId(null);
    } 
    // Otherwise keep the audio blob for use with new presentation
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

  // Using the existing handleCloseComments function
  const handleAddComment = async (comment: string) => {
    if (!selectedPresentation || !comment.trim()) return;

    try {
      // Check if this is a delivered file
      const hasDeliveredFile = selectedPresentation.delivered_file_path ||
                              (selectedPresentation.status === 'delivered') ||
                              (selectedPresentation.status === 'delivered_via_email');
      
      let response;
      
      if (hasDeliveredFile) {
        // Use request-changes endpoint for delivered files
        response = await fetch(`/api/presentations/${selectedPresentation.presentation_id}/request-changes`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            comment,
            file_type: 'delivered'
          }),
        });
      } else {
        // Use comments endpoint for source files
        response = await fetch('/api/comments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            presentation_id: selectedPresentation.presentation_id,
            comment_text: comment,
            file_type: 'source'
          }),
        });
      }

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
      <DashboardLayout role="admin">
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-gray-900"></div>
        </div>
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout role="admin">
        <div className="flex items-center justify-center h-full">
          <div className="text-red-500">{error}</div>
        </div>
      </DashboardLayout>
    );
  }

  // Implement a robust approach to assign presentations to tabs
  const assignedPresentations = new Set<number>();
  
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
  
  // Use a Map for delivered presentations to ensure we only get one presentation per salesperson/file combination
  const deliveredMap = new Map();
  
  // Process presentations with 'Delivered' status
  presentations.forEach(p => {
    // Skip if already assigned to another tab
    if (assignedPresentations.has(p.id)) {
      return;
    }
    
    // Include presentations with status 'delivered' or 'delivered_via_email'
    const status = (p.status || '').toLowerCase();
    if (status === 'delivered' || status === 'delivered_via_email') {
      // Create a unique key using presentation_id to ensure uniqueness
      // This ensures we don't show the same presentation multiple times
      const key = `${p.id}`;
      
      // If we haven't seen this presentation or this is newer, add it
      if (!deliveredMap.has(key)) {
        deliveredMap.set(key, p);
        assignedPresentations.add(p.id);
      }
    }
  });
  
  // Convert map values to array and sort
  const deliveredPresentations = Array.from(deliveredMap.values())
    .sort((a, b) => {
      const dateA = a.delivered_upload_date ? new Date(a.delivered_upload_date).getTime() : 
                   (a.upload_date ? new Date(a.upload_date).getTime() : 0);
      const dateB = b.delivered_upload_date ? new Date(b.delivered_upload_date).getTime() : 
                   (b.upload_date ? new Date(b.upload_date).getTime() : 0);
      return dateB - dateA; // Newest first
    });
  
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
    });

  // For the "All" tab, deduplicate presentations by ID
  const uniquePresentationsMap = new Map<number, Presentation>();
  
  presentations.forEach(p => {
    if (!uniquePresentationsMap.has(p.id)) {
      uniquePresentationsMap.set(p.id, p);
    }
  });
  
  const allPresentations = Array.from(uniquePresentationsMap.values())
    .sort((a, b) => {
      // Sort by upload date (newest first)
      const dateA = a.upload_date ? new Date(a.upload_date).getTime() : 0;
      const dateB = b.upload_date ? new Date(b.upload_date).getTime() : 0;
      return dateB - dateA;
    });
    
  // Log presentation counts for verification
  console.log('Presentation counts after filtering:', {
    total: presentations.length,
    source: sourcePresentations.length,
    delivered: deliveredPresentations.length,
    archive: archivedPresentations.length,
    all: allPresentations.length,
    assignedPresentations: assignedPresentations.size
  });

  return (
    <DashboardLayout role="admin">
      <div className="p-6">
        <h1 className="text-2xl font-semibold mb-6">Admin Dashboard</h1>
        
        {/* Button to toggle upload form */}
        {!showUploadForm ? (
          <button
            onClick={() => setShowUploadForm(true)}
            className="mb-6 flex items-center px-4 py-2 bg-[#f5a623] text-white rounded-md hover:bg-[#d48c1c]"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clipRule="evenodd" />
            </svg>
            Create New Presentation
          </button>
        ) : (
          /* Add presentation upload form */
          <div className="mb-6 bg-white p-6 rounded-lg shadow-md">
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
        
        <Tabs defaultValue="source" className="w-full" onValueChange={(value) => {
          console.log('Tab changed to:', value);
          setActiveTab(value);
        }}>
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="source">Source Files ({sourcePresentations.length})</TabsTrigger>
            <TabsTrigger value="delivered">Delivered Files ({deliveredPresentations.length})</TabsTrigger>
            <TabsTrigger value="all">All Files ({allPresentations.length})</TabsTrigger>
            <TabsTrigger value="archive">Archive ({archivedPresentations.length})</TabsTrigger>
            <TabsTrigger value="team">Team Members ({teamMembers.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="source">
            {sourcePresentations.length === 0 ? (
              <div className="text-center py-4">No source presentations found</div>
            ) : (
              <div className="w-full">

                <PresentationList
                  presentations={sourcePresentations}
                  showUserInfo={true}
                  isAdmin={true}
                  onViewPresentation={(presentation) => {
                    console.log('View presentation clicked:', presentation);
                    // Use source_file_path which is guaranteed to exist in the unified schema
                    const fileUrl = `${window.location.origin}${presentation.source_file_path || presentation.file_path}`;
                    window.open(fileUrl, "_blank");
                  }}
                  onApprove={handleApprovePresentation}
                  onRecordVoiceNote={(presentationId) => {
                    setRecordingPresentationId(presentationId);
                    setIsRecordingWithUpload(true);
                  }}
                  onRequestChanges={async (presentationId, comment) => {
                    // If comment is empty, open the comments modal instead
                    if (!comment) {
                      const presentation = presentations.find(p => p.id === presentationId);
                      if (presentation) {
                        setSelectedPresentation(presentation);
                        setShowCommentsModal(true);
                        return;
                      }
                    }
                    
                    try {
                      const response = await fetch(`/api/presentations/${presentationId}/request-changes`, {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({ 
                          comment,
                          file_type: 'delivered' // Include file_type parameter
                        }),
                      });

                      // Get error message details if available
                      if (!response.ok) {
                        const errorText = await response.text();
                        let errorMessage;
                        try {
                          const errorData = JSON.parse(errorText);
                          errorMessage = errorData.error || `HTTP error! status: ${response.status}`;
                        } catch {
                          errorMessage = `HTTP error! status: ${response.status}`;
                        }
                        console.error('Request changes failed:', errorMessage);
                        toast.error('Failed to request changes: ' + errorMessage);
                        return; // Return without throwing to prevent unhandled rejection
                      }

                      toast.success('Changes requested successfully');
                      
                      // Refresh presentations after requesting changes
                      await fetchPresentations();
                      
                      // Close the comments modal if it's open
                      setShowCommentsModal(false);
                    } catch (error) {
                      console.error('Error requesting changes:', error);
                      toast.error('Failed to request changes: ' + (error instanceof Error ? error.message : 'Unknown error'));
                      // Don't rethrow to prevent the unhandled rejection error
                    }
                  }}
                />
              </div>
            )}
          </TabsContent>

          <TabsContent value="delivered">
            {(() => {
              // Create a final deduplication pass specific to the Delivered tab rendering
              const uniqueDeliveredMap = new Map<number, Presentation>();
              const uniqueFileNames = new Set<string>();
              
              // First deduplicate by presentation ID
              deliveredPresentations.forEach(p => {
                if (!uniqueDeliveredMap.has(p.id)) {
                  uniqueDeliveredMap.set(p.id, p);
                }
              });
              
              // Then deduplicate by file name to ensure the same file doesn't appear twice
              const finalDeliveredPresentations: Presentation[] = [];
              Array.from(uniqueDeliveredMap.values()).forEach(p => {
                const fileName = p.delivered_file_name || p.source_file_name || '';
                if (!uniqueFileNames.has(fileName)) {
                  uniqueFileNames.add(fileName);
                  finalDeliveredPresentations.push(p);
                }
              });
              
              // Return the final component based on the deduplicated presentations
              if (finalDeliveredPresentations.length === 0) {
                return <div className="text-center py-4">No delivered presentations found</div>;
              }
              
              return (
                <div className="w-full">
                  
                  <PresentationList
                    presentations={finalDeliveredPresentations}
                    showUserInfo={true}
                    isAdmin={true}
                    onRecordVoiceNote={(presentationId) => {
                      setRecordingPresentationId(presentationId);
                      setIsRecordingWithUpload(true);
                    }}
                    onViewPresentation={(presentation) => {
                      const fileUrl = `${window.location.origin}${presentation.delivered_file_path || presentation.file_path}`;
                      window.open(fileUrl, "_blank");
                    }}
                    onApprove={handleApprovePresentation}
                    onRequestChanges={async (presentationId, comment) => {
                      // If comment is null/undefined, open the comments modal instead
                      if (comment === null || comment === undefined) {
                        const presentation = presentations.find(p => p.id === presentationId);
                        if (presentation) {
                          // Open the comments modal
                          setSelectedPresentation(presentation);
                          setShowCommentsModal(true);
                          return;
                        }
                      }
                      
                      // If we have a comment, process it
                      try {
                        const response = await fetch(`/api/presentations/${presentationId}/request-changes`, {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                          },
                          body: JSON.stringify({ comment }),
                        });

                        if (!response.ok) {
                          throw new Error('Failed to request changes');
                        }

                        toast.success('Changes requested successfully');
                        
                        // Refresh presentations after requesting changes
                        await fetchPresentations();
                        
                        // Close the modal after successful submission
                        setShowCommentsModal(false);
                        setSelectedPresentation(null);
                      } catch (error) {
                        console.error('Error requesting changes:', error);
                        toast.error('Failed to request changes: ' + (error instanceof Error ? error.message : 'Unknown error'));
                      }
                    }}
                  />
                </div>
              );
            })()}
          </TabsContent>

          <TabsContent value="all">
          {(() => {
            // Deduplicate the all presentations tab too to be absolutely sure
            const uniqueAllMap = new Map<number, Presentation>();
            
            // Add each unique presentation by ID to the map
            allPresentations.forEach(p => {
              if (!uniqueAllMap.has(p.id)) {
                uniqueAllMap.set(p.id, p);
              }
            });
            
            const uniqueAllPresentations = Array.from(uniqueAllMap.values());
            
            if (uniqueAllPresentations.length === 0) {
              return <div className="text-center py-4">No presentations found</div>;
            }
            
            return (
              <div className="w-full">
                
                <PresentationList
                  presentations={uniqueAllPresentations}
                  showUserInfo={true}
                  isAdmin={true}
                  onRecordVoiceNote={(presentationId) => {
                    setRecordingPresentationId(presentationId);
                    setIsRecordingWithUpload(true);
                  }}
                  onViewPresentation={(presentation) => {
                    const filePath = presentation.delivered_file_path || presentation.source_file_path || presentation.file_path;
                    const fileUrl = `${window.location.origin}${filePath}`;
                    window.open(fileUrl, "_blank");
                  }}
                  onApprove={handleApprovePresentation}
                  onRequestChanges={async (presentationId, comment) => {
                    // If comment is empty, open the comments modal instead
                    if (!comment) {
                      const presentation = presentations.find(p => p.id === presentationId);
                      if (presentation) {
                        setSelectedPresentation(presentation);
                        setShowCommentsModal(true);
                        return;
                      }
                    }
                    
                    try {
                      const response = await fetch(`/api/presentations/${presentationId}/request-changes`, {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({ 
                          comment,
                          file_type: 'delivered' // Include file_type parameter
                        }),
                      });

                      // Get error message details if available
                      if (!response.ok) {
                        const errorText = await response.text();
                        let errorMessage;
                        try {
                          const errorData = JSON.parse(errorText);
                          errorMessage = errorData.error || `HTTP error! status: ${response.status}`;
                        } catch {
                          errorMessage = `HTTP error! status: ${response.status}`;
                        }
                        console.error('Request changes failed:', errorMessage);
                        toast.error('Failed to request changes: ' + errorMessage);
                        return; // Return without throwing to prevent unhandled rejection
                      }

                      toast.success('Changes requested successfully');
                      
                      // Refresh presentations after requesting changes
                      await fetchPresentations();
                      
                      // Close the comments modal if it's open
                      setShowCommentsModal(false);
                    } catch (error) {
                      console.error('Error requesting changes:', error);
                      toast.error('Failed to request changes: ' + (error instanceof Error ? error.message : 'Unknown error'));
                      // Don't rethrow to prevent the unhandled rejection error
                    }
                  }}
                />
              </div>
            );
          })()}
          </TabsContent>

          <TabsContent value="archive">
            {archivedPresentations.length === 0 ? (
              <div className="text-center py-4">No archived presentations found</div>
            ) : (
              <div className="w-full">
                <PresentationList
                  presentations={archivedPresentations}
                  showUserInfo={true}
                  isAdmin={true}
                  onViewPresentation={(presentation) => {
                    // Use appropriate file path based on what's available
                    const fileUrl = `${window.location.origin}${
                      presentation.delivered_file_path || presentation.source_file_path || presentation.file_path
                    }`;
                    window.open(fileUrl, "_blank");
                  }}
                />
              </div>
            )}
          </TabsContent>

          <TabsContent value="team">
            {loadingTeamMembers ? (
              <div className="text-center py-4">Loading team members...</div>
            ) : teamMembers.length === 0 ? (
              <div className="text-center py-4">No team members found in your region</div>
            ) : (
              <div className="w-full">
                <div className="bg-white rounded-lg shadow overflow-hidden">
                  <div className="px-6 py-4 border-b border-gray-200">
                    <h3 className="text-lg font-medium text-gray-900">Regional Team Members</h3>
                    <p className="text-sm text-gray-600">All team members in your region</p>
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
                                member.role === 'sub_admin' ? 'bg-green-100 text-green-800' :
                                member.role === 'admin' ? 'bg-purple-100 text-purple-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {member.role === 'salesperson' ? 'Team Member' :
                                 member.role === 'sub_admin' ? 'Manager' :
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