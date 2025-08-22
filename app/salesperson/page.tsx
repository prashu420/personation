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
import PresentationComments from "@/app/components/PresentationComments";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";

interface User {
  id: string;
  email: string;
  name?: string | null;
  role: string;
  department_id: number;
  region_id: number;
}

export default function SalespersonLanding() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [isRecordingWithUpload, setIsRecordingWithUpload] = useState(false);
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  
  // Function to fetch presentations
  const fetchPresentations = async () => {
    try {
      const response = await fetch('/api/presentations/salesperson');
      if (!response.ok) throw new Error('Failed to fetch presentations');
      const data = await response.json();
      setPresentations(data);
    } catch (err) {
      console.error('Error fetching presentations:', err);
      // Handle error appropriately
    }
  };

  if (status === "loading") {
    return <div>Loading...</div>;
  }

  if (status === "unauthenticated") {
    router.push("/auth/signin");
    return null;
  }

  const handleCardClick = (option: string) => {
    if (option === "presentations") {
      // Only presentations should work - redirect to dashboard
      router.push("/salesperson/dashboard");
    } else {
      // All other options show "Feature coming soon"
      alert("Feature coming soon!");
    }
  };

  const handleUpload = async (formData: FormData) => {
    setUploading(true);
    setError(null);
    try {
      const file = formData.get("file");
      const expectedDeliveryDate = formData.get("expectedDeliveryDate");
      const timezone = formData.get("timezone");
      const endClient = formData.get("endClient");

      if (!file || !expectedDeliveryDate || !timezone || !endClient) {
        throw new Error("File, expected delivery date, timezone, and end client are required");
      }

      const apiFormData = new FormData();
      apiFormData.append("file", file);
      apiFormData.append("expectedDeliveryDate", expectedDeliveryDate as string);
      apiFormData.append("timezone", timezone as string);
      apiFormData.append("endClient", endClient as string);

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

  return (
    <DashboardLayout role="salesperson">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-8">Welcome, Salesperson</h1>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Landing Pages Card */}
          <Card 
            onClick={() => handleCardClick("landing-pages")}
            className="p-6 cursor-pointer transform transition-all duration-300 hover:scale-105 hover:shadow-xl bg-gradient-to-br from-blue-50 to-white"
          >
            <div className="h-full flex flex-col justify-between">
              <h2 className="text-xl font-semibold text-gray-800 mb-2">Mockups</h2>
              <p className="text-gray-600">Create and manage Mockups</p>
            </div>
          </Card>

          {/* Proposals Card */}
          <Card 
            onClick={() => handleCardClick("proposals")}
            className="p-6 cursor-pointer transform transition-all duration-300 hover:scale-105 hover:shadow-xl bg-gradient-to-br from-green-50 to-white"
          >
            <div className="h-full flex flex-col justify-between">
              <h2 className="text-xl font-semibold text-gray-800 mb-2">Proposals</h2>
              <p className="text-gray-600">View and manage proposals</p>
            </div>
          </Card>

          {/* Presentations Card */}
          <Card 
            onClick={() => handleCardClick("presentations")}
            className="p-6 cursor-pointer transform transition-all duration-300 hover:scale-105 hover:shadow-xl bg-gradient-to-br from-purple-50 to-white"
          >
            <div className="h-full flex flex-col justify-between">
              <h2 className="text-xl font-semibold text-gray-800 mb-2">Presentations</h2>
              <p className="text-gray-600">Manage your presentations</p>
            </div>
          </Card>

          {/* Credentials Card */}
          <Card 
            onClick={() => handleCardClick("credentials")}
            className="p-6 cursor-pointer transform transition-all duration-300 hover:scale-105 hover:shadow-xl bg-gradient-to-br from-yellow-50 to-white"
          >
            <div className="h-full flex flex-col justify-between">
              <h2 className="text-xl font-semibold text-gray-800 mb-2">Credentials</h2>
              <p className="text-gray-600">View and manage credentials</p>
            </div>
          </Card>

          {/* RFP Card */}
          <Card 
            onClick={() => handleCardClick("rfp")}
            className="p-6 cursor-pointer transform transition-all duration-300 hover:scale-105 hover:shadow-xl bg-gradient-to-br from-red-50 to-white"
          >
            <div className="h-full flex flex-col justify-between">
              <h2 className="text-xl font-semibold text-gray-800 mb-2">RFP</h2>
              <p className="text-gray-600">Manage RFP documentation</p>
            </div>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}