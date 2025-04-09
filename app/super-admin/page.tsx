"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import DashboardLayout from "@/app/components/DashboardLayout";
import PresentationList from "@/app/components/PresentationList";
import UserManagement from "@/app/components/UserManagement";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";

interface Presentation {
  id: number;
  presentation_id: number;
  file_name: string;
  file_path: string;
  expected_delivery_date: string;
  voice_note_path: string | null;
  upload_date: string;
  type: 'original' | 'revised';
  salesperson: {
    username: string;
    email: string;
    department: string;
  };
}

export default function SuperAdminDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("source");
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const handleUploadRevised = async (presentationId: number, file: File) => {
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("originalPresentationId", presentationId.toString());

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

      await fetchPresentations();
      toast.success("Revised presentation uploaded successfully");
    } catch (err) {
      console.error("Error uploading revised presentation:", err);
      const errorMessage = err instanceof Error ? err.message : "Failed to upload revised presentation";
      toast.error(errorMessage);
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

  const sourcePresentations = presentations
    .filter(p => p.type === 'original')
    .map(p => ({ ...p, presentation_id: p.id }))
    .sort((a, b) => new Date(a.expected_delivery_date).getTime() - new Date(b.expected_delivery_date).getTime());

  const deliveredPresentations = presentations
    .filter(p => p.type === 'revised')
    .map(p => ({ ...p, presentation_id: p.id }))
    .sort((a, b) => new Date(b.upload_date).getTime() - new Date(a.upload_date).getTime());

  const allPresentations = presentations
    .map(p => ({ ...p, presentation_id: p.id }))
    .sort((a, b) => {
      if (a.type === 'original' && b.type === 'original') {
        // For source files, sort by nearest expected delivery date
        return new Date(a.expected_delivery_date).getTime() - new Date(b.expected_delivery_date).getTime();
      } else if (a.type === 'revised' && b.type === 'revised') {
        // For delivered files, sort by most recent upload date
        return new Date(b.upload_date).getTime() - new Date(a.upload_date).getTime();
      } else {
        // If comparing different types, show source files first
        return a.type === 'original' ? -1 : 1;
      }
    });

  return (
    <DashboardLayout role="super_admin">
      <div className="p-6">
        <h1 className="text-2xl font-semibold mb-6">Super Admin Dashboard</h1>
        
        <Tabs defaultValue="source" className="w-full" onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="source">Source Files ({sourcePresentations.length})</TabsTrigger>
            <TabsTrigger value="delivered">Delivered Files ({deliveredPresentations.length})</TabsTrigger>
            <TabsTrigger value="users">User Management</TabsTrigger>
            <TabsTrigger value="all">All Files ({presentations.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="source">
            {sourcePresentations.length === 0 ? (
              <div className="text-center py-4">No source presentations found</div>
            ) : (
              <PresentationList
                presentations={sourcePresentations}
                showUserInfo={true}
                isSuperAdmin={true}
                onViewPresentation={(presentation) => {
                  const fileUrl = `${window.location.origin}${presentation.file_path}`;
                  window.open(fileUrl, "_blank");
                }}
                onUploadRevised={handleUploadRevised}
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
                isSuperAdmin={true}
                onViewPresentation={(presentation) => {
                  const fileUrl = `${window.location.origin}${presentation.file_path}`;
                  window.open(fileUrl, "_blank");
                }}
              />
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
                presentations={allPresentations}
                showUserInfo={true}
                isSuperAdmin={true}
                onViewPresentation={(presentation) => {
                  const fileUrl = `${window.location.origin}${presentation.file_path}`;
                  window.open(fileUrl, "_blank");
                }}
                onUploadRevised={handleUploadRevised}
              />
            )}
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
} 