"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import DashboardLayout from "@/app/components/DashboardLayout";
import PresentationList from "@/app/components/PresentationList";
import PresentationUploadForm from "@/app/components/PresentationUploadForm";
import VoiceRecorder from "@/app/components/VoiceRecorder";
import { FiPlus, FiMic } from "react-icons/fi";
import { Presentation } from "@/app/types/presentation";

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [recordingPresentationId, setRecordingPresentationId] = useState<number | null>(null);
  const [isRecordingWithUpload, setIsRecordingWithUpload] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [activeTab, setActiveTab] = useState<"source" | "delivered">("source");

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

      // Map the response data to match the Presentation type
      const mappedData = data.map((item: any) => ({
        id: item.id,
        presentation_id: item.id,
        file_name: item.file_name,
        file_path: item.file_path,
        expected_delivery_date: item.expected_delivery_date,
        voice_note_path: item.voice_note_path,
        upload_date: item.upload_date,
        type: item.type,
        salesperson: {
          username: session?.user?.name || '',
          email: session?.user?.email || '',
          department: item.department_name || ''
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

  const getFilteredPresentations = () => {
    return presentations
      .filter(p => p.type === (activeTab === "source" ? "original" : "revised"))
      .sort((a, b) => {
        if (activeTab === "source") {
          // Sort source presentations by nearest expected delivery date
          return new Date(a.expected_delivery_date).getTime() - new Date(b.expected_delivery_date).getTime();
        } else {
          // Sort delivered presentations by most recent upload date
          return new Date(b.upload_date).getTime() - new Date(a.upload_date).getTime();
        }
      });
  };

  const handleUpload = async (formData: FormData) => {
    setUploading(true);
    setError(null);
    try {
      const file = formData.get("file");
      const expectedDeliveryDate = formData.get("expectedDeliveryDate");

      if (!file || !expectedDeliveryDate) {
        throw new Error("File and expected delivery date are required");
      }

      const apiFormData = new FormData();
      apiFormData.append("file", file);
      apiFormData.append("expectedDeliveryDate", expectedDeliveryDate as string);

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

  if (loading) return <div>Loading...</div>;

  return (
    <DashboardLayout role="salesperson">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex justify-between items-center mb-6">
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

        <div className="mb-6">
          <div className="flex space-x-4">
            <button
              onClick={() => setActiveTab("source")}
              className={`px-4 py-2 rounded-md ${
                activeTab === "source"
                  ? "bg-[#f5a623] text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              Source Files
            </button>
            <button
              onClick={() => setActiveTab("delivered")}
              className={`px-4 py-2 rounded-md ${
                activeTab === "delivered"
                  ? "bg-[#f5a623] text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              Delivered Files
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative" role="alert">
            <strong className="font-bold">Error: </strong>
            <span className="block sm:inline">{error}</span>
          </div>
        )}

        {showUploadForm && activeTab === "source" && (
          <div className="mb-8">
            <div className="bg-white p-6 rounded-lg shadow-md">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold">Upload New Presentation</h2>
                <button
                  onClick={() => setIsRecordingWithUpload(true)}
                  className="flex items-center px-4 py-2 bg-[#f5a623] text-white rounded-md hover:bg-[#d48c1c]"
                >
                  <FiMic className="w-5 h-5 mr-2" />
                  Record Voice Note
                </button>
              </div>
              <PresentationUploadForm
                onSubmit={handleUpload}
                isUploading={uploading}
                error={error}
              />
            </div>
          </div>
        )}

        <div className="bg-white rounded-lg shadow-md">
          <div className="p-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">
              {activeTab === "source" ? "Source Files" : "Delivered Files"}
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              {activeTab === "source" 
                ? "Source files sorted by nearest expected delivery date"
                : "Delivered files sorted by delivery date"}
            </p>
          </div>
          <PresentationList
            presentations={getFilteredPresentations()}
            onViewPresentation={handleViewPresentation}
            showUserInfo={false}
            isRevisedView={activeTab === "delivered"}
          />
        </div>

        {/* Voice Recorder Modal */}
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
              />
              <button
                onClick={() => {
                  setRecordingPresentationId(null);
                  setIsRecordingWithUpload(false);
                }}
                className="mt-4 w-full bg-gray-200 text-gray-800 py-2 px-4 rounded-md hover:bg-gray-300"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
} 