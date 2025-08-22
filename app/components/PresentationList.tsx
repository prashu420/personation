"use client";

import { useState, lazy, Suspense } from "react";
import type { JSX } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FiEye, FiMessageCircle, FiClock, FiCheck, FiUpload, FiMoreVertical, FiChevronDown, FiChevronUp, FiMail } from "react-icons/fi";
import PresentationComments from "@/app/components/PresentationComments";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/app/components/ui/dropdown-menu";

// Lazy load the icons
const FiFile = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiFile })));
const FiMic = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiMic })));
const FiPlay = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiPlay })));
const FiPause = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiPause })));
const FiX = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiX })));
const FiDownload = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiDownload })));
const FiEdit = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiEdit })));
const FiTrash2 = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiTrash2 })));

import { Presentation as DashboardPresentation } from '../types/presentation';

// Notes are now included in the Presentation interface in types/presentation.ts

export type Presentation = DashboardPresentation;

interface AudioPlayerState {
  isPlaying: boolean;
  presentationId: number | null;
  audio: HTMLAudioElement | null;
}

interface PresentationListProps {
  presentations: Presentation[];
  showUserInfo?: boolean;
  onViewPresentation: (presentation: Presentation) => void;
  isSuperAdmin?: boolean;
  isAdmin?: boolean;
  isSubAdmin?: boolean;
  isSalesperson?: boolean;
  onUploadRevised?: (presentationId: number, file: File) => Promise<void>;
  onApprove?: (presentationId: number) => Promise<void>;
  onRequestChanges?: (presentationId: number, comment: string | null | undefined) => Promise<void>;
  commentButtonLabel?: string; // New prop for custom comment button label
  isRevisedView?: boolean;
  onUpdateStatus?: (presentationId: number, status: string) => Promise<void>;
  onDelete?: (presentationId: number) => Promise<void>;
  onRecordVoiceNote?: (presentationId: number) => void;
  uploadingFiles?: Set<number>; // New prop for tracking uploading files
}

const ROWS_PER_PAGE = 15;

// Helper function to extract clean filename by removing timestamp prefix
const getCleanFileName = (storedFileName: string): string => {
  // Remove timestamp prefix (format: 1234567890123-filename.ext)
  const match = storedFileName.match(/^\d+-(.+)$/);
  return match ? match[1] : storedFileName;
};

// Helper function to truncate file names for display
const truncateFileName = (fileName: string | undefined | null, maxLength: number = 20) => {
  if (!fileName) return 'No source file';
  return fileName.length > maxLength ? 
    `${fileName.substring(0, maxLength)}...` : 
    fileName;
};

export default function PresentationList({ 
  presentations, 
  showUserInfo = false, 
  onViewPresentation,
  isSuperAdmin = false,
  isAdmin = false,
  isSubAdmin = false,
  isSalesperson = false,
  onUploadRevised,
  onApprove,
  onRequestChanges,
  commentButtonLabel = 'Request Changes',
  onUpdateStatus,
  onDelete,
  isRevisedView = false,
  onRecordVoiceNote,
  uploadingFiles = new Set()
}: PresentationListProps) {
  // State
  const [selectedPresentation, setSelectedPresentation] = useState<Presentation | null>(null);
  const [isCommentModalOpen, setIsCommentModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isEditStatusModalOpen, setIsEditStatusModalOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState<'default' | 'expected_date' | 'alphabetical'>('default');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [audioPlayer, setAudioPlayer] = useState<AudioPlayerState>({ isPlaying: false, presentationId: null, audio: null });
  const [comment, setComment] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  // Calculate pagination
  const totalPages = Math.ceil((presentations?.length || 0) / ROWS_PER_PAGE);

  // Sorting and pagination
  const getSortedAndPaginatedPresentations = (): Presentation[] => {
    if (!presentations) return [];

    const sorted = [...presentations].sort((a, b) => {
      if (sortBy === 'default') return 0;
      
      // Upload date sorting removed
      
      if (sortBy === 'expected_date') {
        const dateA = new Date(a.expected_delivery_date).getTime();
        const dateB = new Date(b.expected_delivery_date).getTime();
        return sortDirection === 'desc' ? dateB - dateA : dateA - dateB;
      }
      
      if (sortBy === 'alphabetical') {
        const nameA = (a.source_file_name || a.file_name || '').toLowerCase();
        const nameB = (b.source_file_name || b.file_name || '').toLowerCase();
        return sortDirection === 'desc' ? nameB.localeCompare(nameA) : nameA.localeCompare(nameB);
      }
      
      return 0;
    });

    const startIndex = (currentPage - 1) * ROWS_PER_PAGE;
    const endIndex = startIndex + ROWS_PER_PAGE;
    return sorted.slice(startIndex, endIndex);
  };

  // Enhanced path resolution that works in both dev and production
  const getFullPath = (relativePath: string | undefined) => {
    if (!relativePath) {
      console.log('Empty path provided to getFullPath');
      return '';
    }
    
    console.log('Original relativePath:', relativePath);
    
    // Clean the path - remove leading slash if present
    const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
    
    // In development, use the origin. In production (Docker), use absolute path
    const baseUrl = window.location.origin;
    const fullPath = `${baseUrl}/${cleanPath}`;
    
    console.log('Cleaned path:', cleanPath);
    console.log('Base URL:', baseUrl);
    console.log('Resolved full path:', fullPath);
    return fullPath;
  };

  // Function to sort presentations
  const getSortedPresentations = () => {
    if (!presentations) return [];

    return [...presentations].sort((a, b) => {
      // Default case - keep original order
      if (sortBy === 'default') {
        return 0;
      }
      
      // Sort by expected delivery date
      if (sortBy === 'expected_date') {
        const dateA = new Date(a.expected_delivery_date).getTime();
        const dateB = new Date(b.expected_delivery_date).getTime();
        return sortDirection === 'desc' ? dateB - dateA : dateA - dateB;
      }
      
      // Sort alphabetically by file name
      if (sortBy === 'alphabetical') {
        const nameA = (a.source_file_name || a.file_name || '').toLowerCase();
        const nameB = (b.source_file_name || b.file_name || '').toLowerCase();
        return sortDirection === 'desc' ? nameB.localeCompare(nameA) : nameA.localeCompare(nameB);
      }
      
      return 0;
    });
  };
  
  // Toggle sort direction
  const toggleSort = (newSortBy: 'default' | 'expected_date' | 'alphabetical') => {
    if (newSortBy === sortBy) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(newSortBy);
      setSortDirection('desc'); // Default to descending order when changing sort type
    }
  };

  // Helper function to get status color
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'bg-gray-100 text-gray-800';
      case 'pending_admin_approval':
        return 'bg-yellow-100 text-yellow-800';
      case 'admin_approved':
        return 'bg-blue-100 text-blue-800';
      case 'revised':
        return 'bg-purple-100 text-purple-800';
      case 'changes_requested':
        return 'bg-orange-100 text-orange-800';
      case 'work_in_progress':
        return 'bg-amber-100 text-amber-800';
      case 'completed':
      case 'approved':
        return 'bg-green-100 text-green-800';
      case 'delivered':
        return 'bg-emerald-100 text-emerald-800';
      case 'delivered_via_email':
        return 'bg-purple-100 text-purple-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  // Helper function to get status label
  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'pending':
        return 'Pending';
      case 'pending_admin_approval':
        return 'Pending Admin';
      case 'admin_approved':
        return 'Admin Approved';
      case 'revised':
        return 'Revised';
      case 'changes_requested':
        return 'Changes Requested';
      case 'work_in_progress':
        return 'Work in Progress';
      case 'completed':
        return 'Completed';
      case 'approved':
        return 'Approved';
      case 'delivered':
        return 'Delivered';
      case 'delivered_via_email':
        return 'Delivered via Email';
      default:
        return status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' ');
    }
  };

  const formatDate = (dateString: string | null | undefined): string => {
    if (!dateString) {
      return 'N/A';
    }

    try {
      const dateObj = new Date(dateString);
      
      if (isNaN(dateObj.getTime())) {
        console.error('Invalid date string received by formatDate:', dateString);
        return 'Invalid Date';
      }
      
      // Helper function to truncate timestamp
      const formatTimestamp = (timestamp: string | null | undefined) => {
        if (!timestamp) return 'Unknown time';
        return new Date(timestamp).toLocaleString('en-US', { 
          month: 'short', 
          day: 'numeric', 
          hour: '2-digit', 
          minute: '2-digit',
          hour12: true
        });
      };

      // Format the date without any timezone conversion
      return dateObj.toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    } catch (error) {
      console.error('Error formatting date:', dateString, error);
      return 'Date Format Error';
    }
  };

  const handleViewVoiceNote = (voiceNotePath: string | null | undefined) => {
    if (voiceNotePath) {
      const url = getFullPath(voiceNotePath);
      setAudioPlayer({ isPlaying: true, presentationId: selectedPresentation?.presentation_id ?? null, audio: new Audio(url) });
    }
  };

  const handleDownloadRevised = (presentation: Presentation) => {
    const url = getFullPath(presentation.delivered_file_path || presentation.file_path);
    if (url) window.open(url, '_blank');
  };

  const handlePlayVoiceNote = async (voiceNotePath: string | null | undefined, presentationId: number) => {
    if (!voiceNotePath) return;
    try {
      if (audioPlayer.isPlaying && audioPlayer.presentationId === presentationId) {
        // Stop playing if it's the same presentation
        audioPlayer.audio?.pause();
        setAudioPlayer({ isPlaying: false, presentationId: null, audio: null });
        return;
      }

      // Stop any currently playing audio
      if (audioPlayer.audio) {
        audioPlayer.audio.pause();
      }

      const fullPath = getFullPath(voiceNotePath);
      console.log('Playing voice note from:', fullPath);
      
      const audio = new Audio(fullPath);
      
      audio.onended = () => {
        setAudioPlayer({ isPlaying: false, presentationId: null, audio: null });
      };

      audio.onerror = (e) => {
        console.error('Audio error:', e);
        console.error('Failed to load audio from path:', fullPath);
        alert(`Error playing voice note. The file might not exist or be inaccessible. Path: ${fullPath}`);
        setAudioPlayer({ isPlaying: false, presentationId: null, audio: null });
      };
      
      await audio.play();
      setAudioPlayer({ isPlaying: true, presentationId, audio });
    } catch (error) {
      console.error('Error playing voice note:', error);
      alert('Error playing voice note. Please try again.');
    }
  };

  const handleDownloadFile = (presentation: Presentation) => {
    try {
      console.log('Download requested for presentation:', presentation.presentation_id);
      const role = document.location.pathname.includes('/sub-admin') ? 'sub-admin' : 
                 document.location.pathname.includes('/admin') ? 'admin' : 'salesperson';
      console.log(`USER ROLE: ${role} - Download request`);
      console.log('Full presentation object:', JSON.stringify(presentation, null, 2));
      
      // Check which path is available and log it
      const sourcePath = presentation.source_file_path;
      const legacyPath = presentation.file_path;
      
      console.log('Source file name:', presentation.source_file_name || 'Not available');
      console.log('Source path:', sourcePath || 'Not available');
      console.log('Legacy path:', legacyPath || 'Not available');
      console.log('Using path:', sourcePath || legacyPath || 'No path available');
      
      if (!sourcePath && !legacyPath) {
        console.error('Both source_file_path and file_path are missing');
        alert('Error: No file path available for this presentation.');
        return;
      }
      
      const url = getFullPath(sourcePath || legacyPath);
      console.log('Full download URL:', url);
      
      if (!url) {
        alert('Error: No file path available for this presentation.');
        return;
      }
      
      // Try to fetch the file first to check if it exists
      fetch(url, { method: 'HEAD' })
        .then(response => {
          if (response.ok) {
            console.log('File exists, opening in new tab');
            window.open(url, '_blank');
          } else {
            console.error('File not found on server:', url, 'Status:', response.status);
            alert(`Error: File not found on server (HTTP ${response.status})`);
          }
        })
        .catch(fetchError => {
          console.error('Error checking file existence:', fetchError);
          // Try opening it anyway
          window.open(url, '_blank');
        });
    } catch (error) {
      console.error('Error in handleDownloadFile:', error);
      alert('Error downloading file. The file might not exist or be inaccessible.');
    }
  };
  
  // Function to open the edit modal
  const handleOpenEditModal = (presentation: Presentation) => {
    setSelectedPresentation(presentation);
    setIsEditModalOpen(true);
  };
  
  // Alias handleEditClick to handleOpenEditModal for consistency
  const handleEditClick = handleOpenEditModal;
  
  const handleCloseEditModal = () => {
    setIsEditModalOpen(false);
    setSelectedPresentation(null);
  };
  
  const handleDeleteClick = (presentation: Presentation) => {
    setSelectedPresentation(presentation);
    setIsDeleteConfirmOpen(true);
  };
  
  const handleDeleteConfirm = async () => {
    if (!selectedPresentation) return;
    
    try {
      // First try to use the onDelete prop if provided
      if (onDelete) {
        await onDelete(selectedPresentation.presentation_id);
      } else {
        // Fallback to direct API call if onDelete is not provided
        const response = await fetch(`/api/presentations/${selectedPresentation.presentation_id}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
          },
        });
        
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || 'Failed to delete presentation');
        }
      }
      
      setIsDeleteConfirmOpen(false);
      setSelectedPresentation(null);
      window.location.reload(); // Refresh to show updated list
    } catch (error) {
      console.error('Error deleting presentation:', error);
      alert(`Failed to delete presentation: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };
  
  const handleEditStatus = (presentation: Presentation) => {
    setSelectedPresentation(presentation);
    setSelectedStatus(presentation.status || 'pending');
    setIsEditStatusModalOpen(true);
  };
  
  const handleStatusUpdate = async () => {
    if (!selectedPresentation) return;
    
    try {
      // First try to use the onUpdateStatus prop if provided
      if (onUpdateStatus) {
        await onUpdateStatus(selectedPresentation.presentation_id, selectedStatus as any);
      } else {
        // Fallback to direct API call if onUpdateStatus is not provided
        const response = await fetch(`/api/presentations/${selectedPresentation.presentation_id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ 
            status: selectedStatus,
            // Include any other fields that might be required for the update
            notes: selectedPresentation.notes,
            expected_delivery_date: selectedPresentation.expected_delivery_date,
            timezone: selectedPresentation.timezone
          }),
        });
        
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || 'Failed to update status');
        }
      }
      
      setIsEditStatusModalOpen(false);
      // Update the presentation status locally for immediate feedback
      if (selectedPresentation) {
        selectedPresentation.status = selectedStatus;
      }
      // Trigger a re-render by calling onUpdateStatus if available
      if (onUpdateStatus && selectedPresentation) {
        // This will trigger the parent component to refresh the data
        await onUpdateStatus(selectedPresentation.presentation_id, selectedStatus);
      }
    } catch (error) {
      console.error('Error updating status:', error);
      alert(`Failed to update status: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const handleRequestChanges = (presentationId: number) => {
    const presentation = presentations.find(p => p.presentation_id === presentationId);
    if (presentation && onRequestChanges) {
      // We just want to show the modal, not submit anything yet
      // Pass null or undefined, not empty string, to indicate this is just opening the modal
      onRequestChanges(presentationId, null);
    }
  };

  // Remove local comment handling - let parent component handle it
  // The onRequestChanges callback from the parent will manage all commenting

  const handleOpenComments = (presentation: Presentation) => {
    if (presentation && onRequestChanges) {
      // Let the parent component handle opening comments
      // Pass null, not empty string, to indicate this is just opening the modal
      onRequestChanges(presentation.presentation_id, null);
    }
  };

  // Helper function to get action menu for a presentation
  const getActionsMenu = (presentation: Presentation) => {
    const actions: { label: string; icon: JSX.Element; onClick?: () => void; className?: string; disabled?: boolean }[] = [];
    
    // Check if this is a source-only presentation or has delivered file
    const hasDeliveredFile = !!presentation.delivered_file_name;
    const status = presentation.status || 'pending';
    
    // Comments button is now added directly in the main UI, no longer needed in dropdown
    
    // Add more info logs to help debug
    console.log('Rendering workflow actions:', {
      id: presentation.id,
      hasDeliveredFile,
      status,
      isSuperAdmin,
      isAdmin,
      isSubAdmin
    });
    
    // Super Admin workflow actions
    if (isSuperAdmin) {
      // For presentations without a delivered file yet (equivalent to old 'original' type)
      // OR for presentations that had changes requested and need a new file
      if (!hasDeliveredFile || status === 'changes_requested') {
        const canUpdateStatus = isSuperAdmin || status === 'admin_approved' || status === 'work_in_progress';
        
        // Upload Delivered action
        if (onUploadRevised) {
          const isUploading = uploadingFiles.has(presentation.presentation_id);
          actions.push({
            label: isUploading ? 'Uploading...' : 'Upload Delivered',
            icon: isUploading ? (
              <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <FiUpload className="w-4 h-4" />
            ),
            onClick: isUploading ? undefined : () => {
              const input = document.createElement('input');
              input.type = 'file';
              input.accept = '.ppt,.pptx,.pdf';
              input.onchange = (e) => {
                const file = (e.target as HTMLInputElement).files?.[0];
                if (file) onUploadRevised(presentation.presentation_id, file);
              };
              input.click();
            },
            className: isUploading ? 'text-gray-400 cursor-not-allowed' : 'text-indigo-600',
            disabled: isUploading
          });
        }
        
        // Status update actions for source files
        if (canUpdateStatus && onUpdateStatus) {
          // Super admin gets more status options
          if (isSuperAdmin) {
            // Quick status change buttons for super admin
            if (status !== 'work_in_progress') {
              actions.push({
                label: 'Work in Progress',
                icon: <FiClock className="w-4 h-4" />,
                onClick: () => onUpdateStatus(presentation.presentation_id, 'work_in_progress'),
                className: 'text-yellow-600'
              });
            }
            if (status !== 'completed') {
              actions.push({
                label: 'Complete',
                icon: <FiCheck className="w-4 h-4" />,
                onClick: () => onUpdateStatus(presentation.presentation_id, 'completed'),
                className: 'text-green-600'
              });
            }
            if (status !== 'delivered' && presentation.delivered_file_name) {
              actions.push({
                label: 'Mark Delivered',
                icon: <FiCheck className="w-4 h-4" />,
                onClick: () => onUpdateStatus(presentation.presentation_id, 'delivered'),
                className: 'text-blue-600'
              });
            }
          } else {
            // Regular status updates for non-super admin
            if (status === 'admin_approved') {
              actions.push({
                label: 'Work in Progress',
                icon: <FiClock className="w-4 h-4" />,
                onClick: () => onUpdateStatus(presentation.presentation_id, 'work_in_progress'),
                className: 'text-yellow-600'
              });
            }
            if (status === 'admin_approved' || status === 'work_in_progress') {
              actions.push({
                label: 'Complete',
                icon: <FiCheck className="w-4 h-4" />,
                onClick: () => onUpdateStatus(presentation.presentation_id, 'completed'),
                className: 'text-green-600'
              });
            }
          }
        }
      }
      
      // Actions for presentations with a delivered file
      if (presentation.delivered_file_name && status !== 'approved' && status !== 'changes_requested') {
        // Status update actions for delivered files
        if (onUpdateStatus) {
          if (isSuperAdmin) {
            // Super admin can change status from any state
            if (status !== 'work_in_progress') {
              actions.push({
                label: 'Work in Progress',
                icon: <FiClock className="w-4 h-4" />,
                onClick: () => onUpdateStatus(presentation.presentation_id, 'work_in_progress'),
                className: 'text-yellow-600'
              });
            }
            if (status !== 'completed') {
              actions.push({
                label: 'Complete',
                icon: <FiCheck className="w-4 h-4" />,
                onClick: () => onUpdateStatus(presentation.presentation_id, 'completed'),
                className: 'text-green-600'
              });
            }
            if (status !== 'delivered') {
              actions.push({
                label: 'Mark Delivered',
                icon: <FiCheck className="w-4 h-4" />,
                onClick: () => onUpdateStatus(presentation.presentation_id, 'delivered'),
                className: 'text-blue-600'
              });
            }
            if (status !== 'delivered_via_email') {
              actions.push({
                label: 'Mark Delivered via Email',
                icon: <FiMail className="w-4 h-4" />,
                onClick: () => onUpdateStatus(presentation.presentation_id, 'delivered_via_email'),
                className: 'text-purple-600'
              });
            }
          } else {
            // Regular status updates for non-super admin
            if (status === 'changes_requested' || status === 'admin_approved') {
              actions.push({
                label: 'Work in Progress',
                icon: <FiClock className="w-4 h-4" />,
                onClick: () => onUpdateStatus(presentation.presentation_id, 'work_in_progress'),
                className: 'text-yellow-600'
              });
            }
            if (status === 'work_in_progress' || status === 'changes_requested' || status === 'admin_approved') {
              actions.push({
                label: 'Complete',
                icon: <FiCheck className="w-4 h-4" />,
                onClick: () => onUpdateStatus(presentation.presentation_id, 'completed'),
                className: 'text-green-600'
              });
            }
          }
        }
        
        // Request Changes action for delivered files
        if (onRequestChanges) {
          actions.push({
            label: 'Request Changes',
            icon: <FiMessageCircle className="w-4 h-4" />,
            onClick: () => handleOpenComments(presentation),
            className: 'text-orange-600'
          });
        }
      }
    }
    
    // Admin or Sub-Admin approval flow
    if (isAdmin || isSubAdmin) {
      
      // For source files without delivered files (equivalent to old 'original' type)
      if (!presentation.delivered_file_name) {
        // Approval action only for source files
        if ((status === 'pending' || status === 'changes_requested') && onApprove) {
          actions.push({
            label: 'Approve as Admin',
            icon: <FiCheck className="w-4 h-4" />,
            onClick: () => onApprove(presentation.presentation_id),
            className: 'text-green-600'
          });
        }
        
        // Upload Revised action
        if (onUploadRevised) {
          const isUploading = uploadingFiles.has(presentation.presentation_id);
          actions.push({
            label: isUploading ? 'Uploading...' : 'Upload Delivered',
            icon: isUploading ? (
              <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <FiUpload className="w-4 h-4" />
            ),
            onClick: isUploading ? undefined : () => {
              const input = document.createElement('input');
              input.type = 'file';
              input.accept = '.ppt,.pptx,.pdf';
              input.onchange = (e) => {
                const file = (e.target as HTMLInputElement).files?.[0];
                if (file) onUploadRevised(presentation.presentation_id, file);
              };
              input.click();
            },
            className: isUploading ? 'text-gray-400 cursor-not-allowed' : 'text-indigo-600',
            disabled: isUploading
          });
        }
      }

      // Actions for presentations with a delivered file
      if (presentation.delivered_file_name && status !== 'approved') {
        // Archive action for delivered files
        if (onApprove && (status === 'delivered' || status === 'pending_admin_approval')) {
          actions.push({
            label: 'Archive',
            icon: <FiCheck className="w-4 h-4" />,
            onClick: () => onApprove(presentation.presentation_id),
            className: 'text-green-600'
          });
        }
        
        // Request Changes action for revised files
        if (onRequestChanges) {
          actions.push({
            label: commentButtonLabel || 'Request Changes',
            icon: <FiMessageCircle className="w-4 h-4" />,
            onClick: () => handleOpenComments(presentation),
            className: 'text-orange-600'
          });
        }
      }
    }

    // Salesperson specific actions
    if (isSalesperson) {
      // For source files without delivered files (equivalent to old 'original' type)
      if (!presentation.delivered_file_name) {
        // Delete action (only if the presentation is not approved yet)
        if (status === 'pending' && onDelete) {
          actions.push({
            label: 'Delete',
            icon: <FiTrash2 className="w-4 h-4" />,
            onClick: () => handleDeleteClick(presentation),
            className: 'text-red-600'
          });
        }
        
        // Edit notes or details
        actions.push({
          label: 'Edit',
          icon: <FiEdit className="w-4 h-4" />,
          onClick: () => handleOpenEditModal(presentation),
          className: 'text-indigo-600'
        });
        
        // Record voice note action
        if (onRecordVoiceNote) {
          actions.push({
            label: 'Record Voice Note',
            icon: <Suspense fallback={<div>Loading...</div>}><FiMic className="w-4 h-4" /></Suspense>,
            onClick: () => onRecordVoiceNote(presentation.presentation_id),
            className: 'text-purple-600'
          });
        }
        
        // View comments action (only if comments exist)
        if (presentation.comments && presentation.comments.length > 0) {
          actions.push({
            label: 'View Comments',
            icon: <FiMessageCircle className="w-4 h-4" />,
            onClick: () => handleOpenComments(presentation),
            className: 'text-blue-600'
          });
        }
      }
      
      // Actions for presentations with a delivered file
      if (presentation.delivered_file_name && status !== 'approved') {
        // Archive action for delivered files
        if (onApprove && (status === 'delivered' || status === 'pending_admin_approval')) {
          actions.push({
            label: 'Archive',
            icon: <FiCheck className="w-4 h-4" />,
            onClick: () => onApprove(presentation.presentation_id),
            className: 'text-green-600'
          });
        }
        
        // Request Changes action for delivered files
        if (onRequestChanges) {
          actions.push({
            label: 'Request Changes',
            icon: <FiMessageCircle className="w-4 h-4" />,
            onClick: () => handleOpenComments(presentation),
            className: 'text-orange-600'
          });
        }
      }
    }

    if (actions.length === 0) return null;

    return (
      <DropdownMenu>
        <DropdownMenuTrigger className="focus:outline-none">
          <div className="p-2 hover:bg-gray-100 rounded-full transition-colors">
            <FiMoreVertical className="w-5 h-5 text-gray-600" />
          </div>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {actions.map((action, index) => (
            <DropdownMenuItem
              key={index}
              onClick={action.disabled ? undefined : action.onClick}
              className={action.className}
              disabled={action.disabled}
            >
              <span className="mr-2">{action.icon}</span>
              {action.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 overflow-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">#</th>
              {showUserInfo && (
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Name
                </th>
              )}
              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                End Client
              </th>
              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                <button 
                  onClick={() => toggleSort('alphabetical')} 
                  className="flex items-center gap-1 hover:text-blue-600 transition-colors w-full"
                >
                  <span>Source File</span>
                  <span className="text-blue-600 opacity-50 hover:opacity-100">
                    {sortBy === 'alphabetical' ? (
                      sortDirection === 'desc' ? <FiChevronDown className="w-4 h-4" /> : <FiChevronUp className="w-4 h-4" />
                    ) : (
                      <FiChevronDown className="w-4 h-4 opacity-30" />
                    )}
                  </span>
                </button>
              </th>
              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Delivered File</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                <button 
                  onClick={() => toggleSort('expected_date')} 
                  className="flex items-center gap-1 hover:text-blue-600 transition-colors w-full"
                >
                  <span>Expected Delivery</span>
                  <span className="text-blue-600 opacity-50 hover:opacity-100">
                    {sortBy === 'expected_date' ? (
                      sortDirection === 'desc' ? <FiChevronDown className="w-4 h-4" /> : <FiChevronUp className="w-4 h-4" />
                    ) : (
                      <FiChevronDown className="w-4 h-4 opacity-30" />
                    )}
                  </span>
                </button>
              </th>
              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-100">
            {getSortedAndPaginatedPresentations().map((presentation, index) => (
              <tr key={presentation.presentation_id || presentation.id} className="hover:bg-gray-50">
                <td className="px-3 py-4 whitespace-nowrap text-sm text-gray-500">{index + 1}</td>
                {showUserInfo && (
                  <td className="px-3 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">{presentation.salesperson?.username}</div>
                    <div className="text-sm text-gray-500">{presentation.salesperson?.department}</div>
                    {presentation.salesperson?.region && (
                      <div className="text-xs text-gray-400">{presentation.salesperson.region}</div>
                    )}
                  </td>
                )}
                <td className="px-3 py-4">
                  <div className="text-sm text-gray-900 font-medium max-w-[120px] break-words" title={presentation.end_client || 'Not specified'}>
                    {presentation.end_client || <span className="text-gray-400 italic">Not specified</span>}
                  </div>
                </td>
                <td className="px-3 py-4 text-sm text-gray-900">
                  <div className="max-w-[250px] break-words" title={presentation.source_file_name || presentation.file_name || 'No source file'}>
                    {presentation.source_file_name || presentation.file_name ?
                      getCleanFileName((presentation.source_file_name || presentation.file_name) || '') :
                      <span className="text-gray-400 italic">No source file</span>}
                  </div>
                </td>
                <td className="px-3 py-4 text-sm text-gray-900">
                  {presentation.delivered_file_name ? (
                    <div className="max-w-[250px] break-words text-blue-600" title={presentation.delivered_file_name}>
                      {getCleanFileName(presentation.delivered_file_name || '')}
                    </div>
                  ) : (
                    <span className="text-gray-400 italic">Not delivered yet</span>
                  )}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                  <div className="flex flex-col">
                    <span>
                      {presentation.expected_delivery_date 
                        ? formatDate(presentation.expected_delivery_date) 
                        : 'Not specified'}
                    </span>
                    {presentation.timezone && (
                      <span className="text-xs text-gray-400">
                        {presentation.timezone}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-4 whitespace-nowrap">
                  {isSuperAdmin && onUpdateStatus ? (
                    <select
                      value={presentation.status || 'pending'}
                      onChange={(e) => onUpdateStatus(presentation.presentation_id, e.target.value)}
                      className={`px-2 text-xs leading-5 font-semibold rounded-full border-0 ${getStatusColor(presentation.status || 'pending')} cursor-pointer hover:opacity-80`}
                      style={{ backgroundColor: 'transparent' }}
                    >
                      <option value="pending_admin_approval">Pending Admin</option>
                      <option value="admin_approved">Admin Approved</option>
                      <option value="work_in_progress">Work in Progress</option>
                      <option value="completed">Completed</option>
                      <option value="delivered">Delivered</option>
                      <option value="delivered_via_email">Delivered via Email</option>
                      <option value="changes_requested">Changes Requested</option>
                      <option value="approved">Approved</option>
                    </select>
                  ) : (
                    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(presentation.status || 'pending')}`}>
                      {getStatusLabel(presentation.status || 'pending')}
                    </span>
                  )}
                </td>
                <td className="px-2 py-4 whitespace-nowrap text-sm text-gray-500">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleEditClick(presentation)}
                      className="text-indigo-600 hover:text-indigo-900 flex items-center gap-1"
                      title="Edit presentation"
                    >
                      <Suspense fallback={<div>Loading...</div>}>
                        <FiEdit className="w-4 h-4" />
                      </Suspense>
                      Edit
                    </button>

                    {/* Comments button - available for all users */}
                    <button
                      onClick={() => handleOpenComments(presentation)}
                      className="text-blue-600 hover:text-blue-900 flex items-center gap-1"
                      title="View and add comments"
                    >
                      <FiMessageCircle className="w-4 h-4" />
                      Comments
                    </button>

                    {/* Download source file button */}
                    <button
                      onClick={() => handleDownloadFile(presentation)}
                      className="text-blue-600 hover:text-blue-900 flex items-center gap-1"
                      title="Download source file"
                    >
                      <Suspense fallback={<div>Loading...</div>}>
                        <FiDownload className="w-4 h-4" />
                      </Suspense>
                      Source
                    </button>
                    
                    {/* Direct Admin Approve button - only visible to admins/sub-admins and for pending presentations */}
                    {(isAdmin || isSubAdmin) && (presentation.status === 'pending' || presentation.status === 'pending_admin_approval') && onApprove && (
                      <button
                        onClick={() => {
                          console.log('Approving presentation:', presentation.presentation_id || presentation.id, 'Status:', presentation.status);
                          // Display the toast immediately to show something is happening
                          toast.promise(
                            onApprove(presentation.presentation_id || presentation.id),
                            {
                              loading: 'Approving presentation...',
                              success: 'Presentation approved successfully!',
                              error: (err: Error | unknown) => `Approval failed: ${err instanceof Error ? err.message : 'Unknown error'}`
                            }
                          );
                        }}
                        className="bg-green-100 border border-green-500 text-green-700 hover:bg-green-600 hover:text-white flex items-center gap-1 px-2 py-1 rounded-md transition-colors"
                        title="Approve presentation"
                      >
                        <Suspense fallback={<div>Loading...</div>}>
                          <FiCheck className="w-4 h-4" />
                        </Suspense>
                        Approve
                      </button>
                    )}
                    
                    {/* Download delivered file button - only visible when delivered file exists */}
                    {presentation.delivered_file_path && (
                      <button
                        onClick={() => handleDownloadRevised(presentation)}
                        className="text-green-600 hover:text-green-900 flex items-center gap-1"
                        title="Download delivered file"
                      >
                        <Suspense fallback={<div>Loading...</div>}>
                          <FiDownload className="w-4 h-4" />
                        </Suspense>
                        Delivered
                      </button>
                    )}
                    {getActionsMenu(presentation)}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-3 py-2 bg-white border-t border-gray-200">
            <div className="flex items-center">
              <p className="text-sm text-gray-700">
                Showing <span className="font-medium">{(currentPage - 1) * ROWS_PER_PAGE + 1}</span> to{' '}
                <span className="font-medium">
                  {Math.min(currentPage * ROWS_PER_PAGE, presentations.length)}
                </span>{' '}
                of <span className="font-medium">{presentations.length}</span> presentations
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className={`px-3 py-1 text-sm rounded-md ${currentPage === 1 
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed' 
                  : 'bg-blue-50 text-blue-600 hover:bg-blue-100'}`}
              >
                Previous
              </button>
              <div className="flex gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                  <button
                    key={page}
                    onClick={() => setCurrentPage(page)}
                    className={`px-3 py-1 text-sm rounded-md ${page === currentPage 
                      ? 'bg-blue-600 text-white' 
                      : 'bg-blue-50 text-blue-600 hover:bg-blue-100'}`}
                  >
                    {page}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages}
                className={`px-3 py-1 text-sm rounded-md ${currentPage === totalPages 
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed' 
                  : 'bg-blue-50 text-blue-600 hover:bg-blue-100'}`}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Comment modal removed from here - parent component will handle comments */}

      {/* Delete Confirmation Modal */}
      {isDeleteConfirmOpen && selectedPresentation && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-lg max-w-md w-full">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-semibold text-gray-900">Delete Presentation</h3>
              <button
                onClick={() => setIsDeleteConfirmOpen(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <Suspense fallback={<div>Loading...</div>}>
                  <FiX className="w-6 h-6" />
                </Suspense>
              </button>
            </div>
            
            <p className="text-gray-600 mb-6">Are you sure you want to delete this presentation? This action cannot be undone.</p>
            
            <div className="flex flex-col space-y-2">
              <p className="font-medium">Source File: <span className="font-normal">{getCleanFileName((selectedPresentation.source_file_name || selectedPresentation.file_name) || 'No file name')}</span></p>
              {selectedPresentation.delivered_file_name && (
                <p className="font-medium">Delivered File: <span className="font-normal">{getCleanFileName(selectedPresentation.delivered_file_name || '')}</span></p>
              )}
            </div>
            
            <div className="mt-8 flex justify-end space-x-4">
              <button
                onClick={() => setIsDeleteConfirmOpen(false)}
                className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirm}
                className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 flex items-center"
              >
                <Suspense fallback={<div>Loading...</div>}>
                  <FiTrash2 className="w-4 h-4 mr-2" />
                </Suspense>
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Status Edit Modal */}
      {isEditStatusModalOpen && selectedPresentation && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-lg max-w-md w-full">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-semibold text-gray-900">Edit Status</h3>
              <button
                onClick={() => setIsEditStatusModalOpen(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <Suspense fallback={<div>Loading...</div>}>
                  <FiX className="w-6 h-6" />
                </Suspense>
              </button>
            </div>
            
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Presentation
              </label>
              <p className="text-gray-900">{getCleanFileName((selectedPresentation.source_file_name || selectedPresentation.file_name) || 'No file name')}</p>
            </div>
            
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                End Client
              </label>
              <p className="text-gray-900">{selectedPresentation.end_client || 'Not specified'}</p>
            </div>
            
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Status
              </label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select status</option>
                <option value="pending_admin_approval">Pending Admin Approval</option>
                <option value="admin_approved">Admin Approved</option>
                <option value="work_in_progress">Work in Progress</option>
                <option value="completed">Completed</option>
                <option value="delivered">Delivered</option>
                {isSuperAdmin && (
                  <option value="delivered_via_email">Delivered via Email</option>
                )}
                <option value="changes_requested">Changes Requested</option>
                <option value="approved">Approved</option>
              </select>
            </div>
            
            <div className="flex justify-end space-x-4">
              <button
                onClick={() => setIsEditStatusModalOpen(false)}
                className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300"
              >
                Cancel
              </button>
              <button
                onClick={handleStatusUpdate}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                Update Status
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Edit Modal */}
      {isEditModalOpen && selectedPresentation && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-lg max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-semibold text-gray-900">Presentation Details</h3>
              <button
                onClick={() => {
                  setIsEditModalOpen(false);
                  setSelectedPresentation(null);
                }}
                className="text-gray-500 hover:text-gray-700"
              >
                <Suspense fallback={<div>Loading...</div>}>
                  <FiX className="w-6 h-6" />
                </Suspense>
              </button>
            </div>

            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h4 className="text-sm font-medium text-gray-500">File Name</h4>
                  <p className="text-base text-gray-900">{selectedPresentation.file_name}</p>
                </div>
                <div>
                  <h4 className="text-sm font-medium text-gray-500">Type</h4>
                  <p className="text-base text-gray-900">
                    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${selectedPresentation.type === 'original' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'}`}>
                      {selectedPresentation.type === 'original' ? 'Source' : 'Delivered'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h4 className="text-sm font-medium text-gray-500">Expected Delivery Date</h4>
                  <p className="text-base text-gray-900">{new Date(selectedPresentation.expected_delivery_date).toLocaleString()}</p>
                </div>
                <div>
                  <h4 className="text-sm font-medium text-gray-500">Status</h4>
                  <p className="text-base text-gray-900">
                    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(selectedPresentation.status || 'pending')}`}>
                      {getStatusLabel(selectedPresentation.status || 'pending')}
                    </span>
                  </p>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h4 className="text-sm font-medium text-gray-500">End Client</h4>
                  <p className="text-base text-gray-900">
                    {selectedPresentation.end_client || 'Not specified'}
                  </p>
                </div>
              </div>

              {/* Voice Note Section */}
              <div className="border-t border-gray-200 pt-4">
                <h4 className="text-md font-medium text-gray-700 mb-2">Voice Note</h4>
                {selectedPresentation.voice_note_path ? (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handlePlayVoiceNote(selectedPresentation.voice_note_path!, selectedPresentation.id)}
                      className="text-blue-600 hover:text-blue-900 flex items-center gap-2 px-3 py-2 bg-blue-50 rounded-md"
                    >
                      <Suspense fallback={<div>Loading...</div>}>
                        {audioPlayer.isPlaying && audioPlayer.presentationId === selectedPresentation.id ? (
                          <FiPause className="w-5 h-5" />
                        ) : (
                          <FiPlay className="w-5 h-5" />
                        )}
                      </Suspense>
                      {audioPlayer.isPlaying && audioPlayer.presentationId === selectedPresentation.id ? 'Pause' : 'Play'} Voice Note
                    </button>
                  </div>
                ) : (
                  <p className="text-gray-500 italic">No voice note available</p>
                )}
              </div>

              {/* Notes Section */}
              <div className="border-t border-gray-200 pt-4">
                <h4 className="text-md font-medium text-gray-700 mb-2">Notes</h4>
                {selectedPresentation.notes ? (
                  <div className="bg-gray-50 p-3 rounded-md">
                    <p className="text-gray-800 whitespace-pre-wrap">{selectedPresentation.notes}</p>
                  </div>
                ) : (
                  <p className="text-gray-500 italic">No notes available</p>
                )}
              </div>

              {/* Comments Section */}
              <div className="border-t border-gray-200 pt-4">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-md font-medium text-gray-700">Comments</h4>
                  <button
                    onClick={() => {
                      setIsEditModalOpen(false);
                      setSelectedPresentation(null);
                      handleOpenComments(selectedPresentation);
                    }}
                    className="text-sm text-blue-600 hover:text-blue-800 flex items-center gap-1"
                  >
                    <Suspense fallback={<div>Loading...</div>}>
                      <FiMessageCircle className="w-4 h-4" />
                    </Suspense>
                    Add Comment
                  </button>
                </div>
                
                {selectedPresentation.comments && selectedPresentation.comments.length > 0 ? (
                  <div className="space-y-3 max-h-60 overflow-y-auto">
                    {selectedPresentation.comments.map((comment, index) => (
                      <div key={index} className="bg-gray-50 p-4 rounded-md">
                        <div className="flex justify-between items-start">
                          <p className="text-xs text-gray-500">{comment.username || 'User'} · {new Date(comment.created_at).toLocaleString()}</p>
                        </div>
                        <p className="text-sm text-gray-800 mt-1">{comment.comment_text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 italic">No comments yet</p>
                )}
              </div>

              {/* Actions Section */}
              <div className="border-t border-gray-200 pt-4">
                <div className="flex flex-wrap gap-3 justify-between">
                  <div className="flex flex-wrap gap-3">
                    <button
                      onClick={() => handleDownloadFile(selectedPresentation)}
                      className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 flex items-center gap-2"
                    >
                      <Suspense fallback={<div>Loading...</div>}>
                        <FiDownload className="w-4 h-4" />
                      </Suspense>
                      Download
                    </button>
                    
                    <button
                      onClick={() => {
                        setIsEditModalOpen(false);
                        setSelectedPresentation(null);
                        handleEditStatus(selectedPresentation);
                      }}
                      className="px-4 py-2 bg-amber-600 text-white rounded-md hover:bg-amber-700 flex items-center gap-2"
                    >
                      <Suspense fallback={<div>Loading...</div>}>
                        <FiEdit className="w-4 h-4" />
                      </Suspense>
                      Edit Status
                    </button>
                    
                    <button
                      onClick={() => {
                        setIsEditModalOpen(false);
                        setSelectedPresentation(null);
                        handleDeleteClick(selectedPresentation);
                      }}
                      className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 flex items-center gap-2"
                    >
                      <Suspense fallback={<div>Loading...</div>}>
                        <FiTrash2 className="w-4 h-4" />
                      </Suspense>
                      Delete
                    </button>
                  </div>
                  
                  <button
                    onClick={() => {
                      setIsEditModalOpen(false);
                      setSelectedPresentation(null);
                    }}
                    className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
