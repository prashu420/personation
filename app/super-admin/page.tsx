"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import DashboardLayout from "@/app/components/DashboardLayout";
import PresentationList from "@/app/components/PresentationList";
import UserManagement from "@/app/components/UserManagement";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import PresentationComments from "@/app/components/PresentationComments";

interface Presentation {
  id: number;
  presentation_id: number;
  // Source file fields
  source_file_name: string;
  source_file_path: string;
  source_upload_date: string;
  source_uploaded_by: {
    user_id: number;
    username: string;
  };
  // Delivered file fields
  delivered_file_name: string | null | undefined;
  delivered_file_path: string | null | undefined;
  delivered_upload_date: string | null | undefined;
  delivered_by: {
    user_id: number;
    username: string;
  } | null | undefined;
  // Common fields
  expected_delivery_date: string;
  voice_note_path: string | null;
  status: string;
  notes: string;
  salesperson: {
    username: string;
    email: string;
    department: string;
    region: string;
  };
  comments: Comment[];
}

interface Comment {
  comment_id: number;
  user_id: number;
  username: string;
  comment_text: string;
  created_at: string;
  file_type: "source" | "delivered";
}

export default function SuperAdminDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("source");
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPresentation, setSelectedPresentation] = useState<Presentation | null>(null);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState<Set<number>>(new Set());

  const fetchPresentations = async () => {
    try {
      setLoading(true);
      const response = await fetch("/api/presentations/super-admin");
      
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

      setPresentations(data);
      setError(null);
    } catch (err) {
      console.error("Error fetching presentations:", err);
      setError(err instanceof Error ? err.message : "Failed to fetch presentations");
      setPresentations([]);
      toast.error(err instanceof Error ? err.message : "Failed to fetch presentations");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/auth/signin");
    } else if (status === "authenticated" && session?.user?.role !== "super_admin") {
      router.push("/unauthorized");
    }
  }, [status, session, router]);

  useEffect(() => {
    if (session?.user) {
      fetchPresentations();
    }
  }, [session]);

  // Direct upload function for revised files
  const uploadRevisedDirectToGCS = async (file: File, originalPresentationId: number) => {
    try {
      // Step 1: Get signed URL
      console.log('[REVISED-DIRECT-UPLOAD] Getting signed URL for:', file.name);
      toast.loading("Starting revised file upload...", { id: "revised-upload-toast" });

      const signedUrlResponse = await fetch('/api/get-signed-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          fileType: file.type,
          fileSize: file.size,
          folder: 'revised'
        })
      });

      if (!signedUrlResponse.ok) {
        throw new Error('Failed to get signed URL');
      }

      const { signedUrl, filePath, originalFileName } = await signedUrlResponse.json();

      // Step 2: Upload directly to GCS
      console.log('[REVISED-DIRECT-UPLOAD] Uploading to GCS:', filePath);
      toast.loading("Uploading revised file to cloud storage...", { id: "revised-upload-toast" });

      const uploadResponse = await fetch(signedUrl, {
        method: 'PUT',
        body: file,
        headers: {
          'Content-Type': file.type,
        },
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload to GCS');
      }

      // Step 3: Save metadata to database
      console.log('[REVISED-DIRECT-UPLOAD] Saving metadata to database');
      toast.loading("Saving revised file details...", { id: "revised-upload-toast" });

      const metadataResponse = await fetch('/api/presentations/revised/metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filePath,
          originalFileName,
          originalPresentationId
        })
      });

      if (!metadataResponse.ok) {
        throw new Error('Failed to save metadata');
      }

      console.log('[REVISED-DIRECT-UPLOAD] Upload completed successfully');
      toast.success("Revised presentation uploaded successfully!", { id: "revised-upload-toast" });

      return await metadataResponse.json();
    } catch (error) {
      console.error('[REVISED-DIRECT-UPLOAD] Error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Upload failed';
      toast.error(`Revised upload failed: ${errorMessage}`, { id: "revised-upload-toast" });
      throw error;
    }
  };

  const handleUploadRevised = async (presentationId: number, file: File) => {
    try {
      // Add presentation to uploading set
      setUploadingFiles(prev => new Set(prev).add(presentationId));

      console.log("Starting revised presentation upload process");

      // Determine upload method based on file size
      const fileSizeLimit = 30 * 1024 * 1024; // 30MB
      const useDirectUpload = file.size > fileSizeLimit;

      console.log(`[REVISED-UPLOAD-METHOD] File size: ${file.size}, Using ${useDirectUpload ? 'direct' : 'server'} upload`);

      if (useDirectUpload) {
        // Use direct GCS upload for large files
        await uploadRevisedDirectToGCS(file, presentationId);
      } else {
        // Use existing server upload for smaller files
        const formData = new FormData();
        formData.append("file", file);
        formData.append("originalPresentationId", presentationId.toString());

        console.log(`Uploading file ${file.name} for presentation ID ${presentationId}`);
        const response = await fetch("/api/presentations/revised", {
          method: "POST",
          body: formData,
        });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage;
        try {
          const errorData = JSON.parse(errorText);
          errorMessage = errorData.error || "Failed to upload revised presentation";
        } catch {
          errorMessage = errorText || "Failed to upload revised presentation";
        }
        throw new Error(errorMessage);
      }
      
        const uploadResponse = await response.json();
        console.log("File upload successful. Response:", uploadResponse);
        toast.success("Revised presentation uploaded successfully!");
      }

      // Get the presentation details to get the salesperson and send notifications
      console.log(`Finding presentation with ID ${presentationId} to send notifications`);
      
      // First try to find the presentation in the local state
      let presentation = presentations.find(p => p.id === presentationId || p.presentation_id === presentationId);
      
      // If presentation not found in local state, fetch it directly
      if (!presentation) {
        console.log(`Presentation with ID ${presentationId} not found in local state. Fetching directly...`);
        try {
          const presResponse = await fetch(`/api/presentations/${presentationId}`);
          if (presResponse.ok) {
            const presData = await presResponse.json();
            presentation = presData;
            console.log(`Directly fetched presentation data:`, presData);
          }
        } catch (fetchErr) {
          console.error(`Error fetching presentation ${presentationId}:`, fetchErr);
        }
      }
      
      if (presentation) {
        console.log("Found presentation for notification:", {
          id: presentation.id || presentation.presentation_id,
          source_file_name: presentation.source_file_name,
          salesperson: presentation.salesperson
        });
        
        // NOTIFICATION PROCESS STARTS HERE
        console.log("Starting notification process...");
        
        // Get salesperson ID directly from the presentation
        let salespersonId;
        
        // Check if salesperson is an object and extract the ID
        if (typeof presentation.salesperson === 'object' && presentation.salesperson) {
          // Cast to any to access potential properties that might exist at runtime
          const salespersonObj = presentation.salesperson as any;
          salespersonId = salespersonObj.user_id || salespersonObj.id;
          console.log(`Extracted salesperson ID from object: ${salespersonId}`);
        } else {
          // If it's not an object, it might be the ID directly
          salespersonId = presentation.salesperson;
          console.log(`Using direct salesperson ID: ${salespersonId}`);
        }
        
        // Create direct notification for the salesperson
        if (salespersonId) {
          console.log(`Creating notification for salesperson ID: ${salespersonId}`);
          
          // Create userIds array with just the salesperson for now
          const userIds = [salespersonId];
          
          // Add admin IDs - using known actual user IDs from the database
          // User ID 2 is realadmin@example.com (super_admin)
          const adminIds = [2]; // Known admin ID from logs
          // For testing, we'll include all potential admin IDs to ensure someone receives notifications
          const subAdminIds = [3, 4, 5, 6, 7]; 
          
          userIds.push(...adminIds, ...subAdminIds);
          console.log(`Adding notifications for: Salesperson ID ${salespersonId}, Admin IDs [${adminIds.join(', ')}], Sub-Admin IDs [${subAdminIds.join(', ')}]`);
          console.log(`Final user IDs for notifications: ${userIds.join(', ')}`);
        
          if (userIds.length > 0) {
            // Create the notification message
            const fileName = file.name;
            const message = `A new delivered file "${fileName}" has been uploaded for presentation "${presentation.source_file_name}" by Super Admin`;
            
            // Send notification to all relevant users
            const notificationPayload = {
              user_ids: userIds,
              message,
              notification_type: "delivered_file",
              presentation_id: presentationId
            };
            
            try {
              console.log("Sending notifications with payload:", JSON.stringify(notificationPayload, null, 2));
              const notificationResponse = await fetch("/api/notifications", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json"
                },
                body: JSON.stringify(notificationPayload)
              });
              
              if (notificationResponse.ok) {
                const responseData = await notificationResponse.json();
                console.log("Notifications sent successfully:", responseData);
                toast.success("Revised presentation uploaded and notifications sent!");
              } else {
                const errorText = await notificationResponse.text();
                console.error(`Failed to send notifications: ${notificationResponse.status} ${notificationResponse.statusText}`);
                console.error("Error response:", errorText);
                toast.error("Uploaded file but failed to send notifications");
              }
            } catch (error) {
              console.error("Error sending notifications:", error);
              toast.error("Error sending notifications");
            }
          } else {
            console.log("No recipients for notifications");
            toast.success("Revised presentation uploaded!");
          }
        } else {
          console.log("No salesperson ID found for notification");
          toast.success("Revised presentation uploaded!");
        }
      } else {
        console.log(`Presentation with ID ${presentationId} not found after upload`);
        toast.success("Revised presentation uploaded!");
      }
      
      fetchPresentations(); // Refresh the presentations list
    } catch (error) {
      console.error("Error uploading revised presentation:", error);
      toast.error(error instanceof Error ? error.message : "Failed to upload revised presentation");
    } finally {
      // Remove presentation from uploading set
      setUploadingFiles(prev => {
        const newSet = new Set(prev);
        newSet.delete(presentationId);
        return newSet;
      });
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
    if (!selectedPresentation) return;

    try {
      // Always use /api/comments endpoint for superadmin - never change status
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

  const handleApprovePresentation = async (presentationId: number) => {
    try {
      const response = await fetch('/api/presentations/approve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          presentation_id: presentationId,
          notes: 'Approved by super admin'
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

  const handleUpdateStatus = async (presentationId: number, newStatus: string) => {
    try {
      const response = await fetch(`/api/presentations/${presentationId}/update-status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update status');
      }

      const statusLabel = newStatus.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
      toast.success(`Status updated to ${statusLabel}`);
      await fetchPresentations();
    } catch (err) {
      console.error('Error updating presentation status:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  if (status === "loading" || loading) {
    return (
      <DashboardLayout role="super_admin">
        <div className="flex items-center justify-center h-full">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-gray-900"></div>
        </div>
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout role="super_admin">
        <div className="flex items-center justify-center h-full">
          <div className="text-red-500">{error}</div>
        </div>
      </DashboardLayout>
    );
  }

  // Create presentation ID sets to track assignments and avoid duplicates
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
    .map(p => ({
      ...p,
      presentation_id: p.id
    }))
    .sort((a, b) => {
      // Sort by expected delivery date if available
      const dateA = a.expected_delivery_date ? new Date(a.expected_delivery_date).getTime() : 
                  (a.source_upload_date ? new Date(a.source_upload_date).getTime() : 0);
      const dateB = b.expected_delivery_date ? new Date(b.expected_delivery_date).getTime() : 
                  (b.source_upload_date ? new Date(b.source_upload_date).getTime() : 0);
      return dateB - dateA; // Most recent first
    }) as Presentation[];

  // Use a Map for delivered presentations to ensure we only get one presentation per file
  const deliveredMap = new Map<string, Presentation>();
  
  // Process presentations with 'Delivered' status
  presentations.forEach(p => {
    // Skip if already assigned to another tab
    if (assignedPresentations.has(p.id)) {
      return;
    }
    
    // Include presentations with status 'delivered' or 'delivered_via_email'
    const status = (p.status || '').toLowerCase();
    if (status === 'delivered' || status === 'delivered_via_email') {
      // Create a unique key using presentation ID
      const key = `${p.id}`;
      
      // If we haven't seen this presentation before, add it
      if (!deliveredMap.has(key)) {
        deliveredMap.set(key, {
          ...p,
          presentation_id: p.id
        });
        assignedPresentations.add(p.id);
      }
    }
  });
  
  // Convert map values to array and sort
  const deliveredPresentations = Array.from(deliveredMap.values())
    .sort((a, b) => {
      const dateA = a.delivered_upload_date ? new Date(a.delivered_upload_date).getTime() : 
                  (a.source_upload_date ? new Date(a.source_upload_date).getTime() : 0);
      const dateB = b.delivered_upload_date ? new Date(b.delivered_upload_date).getTime() : 
                  (b.source_upload_date ? new Date(b.source_upload_date).getTime() : 0);
      return dateB - dateA; // Newest first
    }) as Presentation[];
  
  // Source presentations are all presentations not yet assigned
  const sourcePresentations = presentations
    .filter(p => !assignedPresentations.has(p.id))
    .map(p => ({
      ...p,
      presentation_id: p.id,
      status: p.status || 'pending'
    }))
    .sort((a, b) => new Date(a.expected_delivery_date).getTime() - new Date(b.expected_delivery_date).getTime()) as Presentation[];

  // All presentations
  const allPresentations = presentations
    .map(p => ({
      ...p,
      presentation_id: p.id,
      status: p.status || 'pending'
    }))
    .sort((a, b) => {
      // If both have delivered files, sort by delivered date
      if (a.delivered_file_name && b.delivered_file_name) {
        const dateA = a.delivered_upload_date ? new Date(a.delivered_upload_date).getTime() : 0;
        const dateB = b.delivered_upload_date ? new Date(b.delivered_upload_date).getTime() : 0;
        return dateB - dateA; // newest first
      }
      // Otherwise sort by source upload date
      const dateA = a.source_upload_date ? new Date(a.source_upload_date).getTime() : 0;
      const dateB = b.source_upload_date ? new Date(b.source_upload_date).getTime() : 0;
      return dateB - dateA; // newest first
    }) as Presentation[];

  return (
    <DashboardLayout role="super_admin">
      <div className="p-6">
        <h1 className="text-2xl font-semibold mb-6">Super Admin Dashboard</h1>
        
        <Tabs defaultValue="source" className="w-full" onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-5 bg-white p-1.5 shadow">
            <TabsTrigger 
              value="source" 
              className="data-[state=active]:bg-[#f5a623] data-[state=active]:text-white text-[#f5a623] hover:text-[#d48c1c] font-medium"
            >
              Source Files ({sourcePresentations.length})
            </TabsTrigger>
            <TabsTrigger 
              value="delivered" 
              className="data-[state=active]:bg-[#f5a623] data-[state=active]:text-white text-[#f5a623] hover:text-[#d48c1c] font-medium"
            >
              Delivered Files ({deliveredPresentations.length})
            </TabsTrigger>
            <TabsTrigger 
              value="archive" 
              className="data-[state=active]:bg-[#f5a623] data-[state=active]:text-white text-[#f5a623] hover:text-[#d48c1c] font-medium"
            >
              Archive ({archivedPresentations.length})
            </TabsTrigger>
            <TabsTrigger 
              value="users" 
              className="data-[state=active]:bg-[#f5a623] data-[state=active]:text-white text-[#f5a623] hover:text-[#d48c1c] font-medium"
            >
              User Management
            </TabsTrigger>
            <TabsTrigger 
              value="all" 
              className="data-[state=active]:bg-[#f5a623] data-[state=active]:text-white text-[#f5a623] hover:text-[#d48c1c] font-medium"
            >
              All Files ({presentations.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="source">
            {sourcePresentations.length === 0 ? (
              <div className="text-center py-4">No source presentations found</div>
            ) : (
              <PresentationList
                presentations={sourcePresentations as unknown as import("@/app/types/presentation").Presentation[]}
                showUserInfo={true}
                isSuperAdmin={true}
                onViewPresentation={(presentation) => {
                  // Use source_file_path which is guaranteed to exist in the unified schema
                  const fileUrl = `${window.location.origin}${presentation.source_file_path}`;
                  window.open(fileUrl, "_blank");
                }}
                onUploadRevised={handleUploadRevised}
                onApprove={handleApprovePresentation}
                onUpdateStatus={handleUpdateStatus}
                uploadingFiles={uploadingFiles}
                onRequestChanges={async (presentationId, comment) => {
                  // If comment is null/undefined, just open the modal
                  if (comment === null || comment === undefined) {
                    const presentation = presentations.find(p => p.id === presentationId);
                    if (presentation) {
                      handleOpenComments(presentation);
                    }
                    return Promise.resolve();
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
                presentations={deliveredPresentations as unknown as import("@/app/types/presentation").Presentation[]}
                showUserInfo={true}
                isSuperAdmin={true}
                onViewPresentation={(presentation) => {
                  // Use delivered_file_path for delivered presentations
                  const fileUrl = `${window.location.origin}${presentation.delivered_file_path}`;
                  window.open(fileUrl, "_blank");
                }}
                onUpdateStatus={handleUpdateStatus}
                onRequestChanges={async (presentationId, comment) => {
                  // If comment is null/undefined, just open the modal
                  if (comment === null || comment === undefined) {
                    const presentation = presentations.find(p => p.id === presentationId);
                    if (presentation) {
                      handleOpenComments(presentation);
                    }
                    return Promise.resolve();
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
              <div className="w-full">
                <PresentationList
                  presentations={archivedPresentations as unknown as import("@/app/types/presentation").Presentation[]}
                  showUserInfo={true}
                  isSuperAdmin={true}
                  onViewPresentation={(presentation) => {
                    // Use the appropriate file path based on what's available
                    const fileUrl = `${window.location.origin}${
                      presentation.delivered_file_path || presentation.source_file_path
                    }`;
                    window.open(fileUrl, "_blank");
                  }}
                  onRequestChanges={async (presentationId, comment) => {
                    const presentation = presentations.find(p => p.presentation_id === presentationId);
                    if (presentation) {
                      handleOpenComments(presentation);
                    }
                    return Promise.resolve();
                  }}
                  onUpdateStatus={handleUpdateStatus}
                />
              </div>
            )}
          </TabsContent>

          <TabsContent value="users">
            <UserManagement />
          </TabsContent>

          <TabsContent value="all">
            {presentations.length === 0 ? (
              <div className="text-center py-4">No presentations found</div>
            ) : (
              <PresentationList
                presentations={allPresentations as unknown as import("@/app/types/presentation").Presentation[]}
                showUserInfo={true}
                isSuperAdmin={true}
                onViewPresentation={(presentation) => {
                  // Use the appropriate file path based on what's available
                  const fileUrl = `${window.location.origin}${
                    presentation.delivered_file_path || presentation.source_file_path
                  }`;
                  window.open(fileUrl, "_blank");
                }}
                onUploadRevised={handleUploadRevised}
                onUpdateStatus={handleUpdateStatus}
                uploadingFiles={uploadingFiles}
                onRequestChanges={async (presentationId, comment) => {
                  // If comment is null/undefined, just open the modal
                  if (comment === null || comment === undefined) {
                    const presentation = presentations.find(p => p.id === presentationId);
                    if (presentation) {
                      handleOpenComments(presentation);
                    }
                    return Promise.resolve();
                  }
                  return Promise.resolve();
                }}
              />
            )}
          </TabsContent>
        </Tabs>
      </div>
      
      {/* Add the Comments Modal */}
      {showCommentsModal && selectedPresentation && (
        <PresentationComments
          presentation={selectedPresentation as unknown as import("@/app/types/presentation").Presentation}
          onClose={handleCloseComments}
          onAddComment={handleAddComment}
        />
      )}
    </DashboardLayout>
  );
}