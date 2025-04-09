"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import DashboardLayout from "@/app/components/DashboardLayout";
import PresentationList from "@/app/components/PresentationList";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Presentation } from "@/app/types/presentation";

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

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/auth/signin");
    } else if (status === "authenticated" && session?.user?.role !== "sub_admin") {
      router.push("/unauthorized");
    }
  }, [status, session, router]);

  useEffect(() => {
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

    const fetchPresentations = async () => {
      try {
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

    if (session?.user) {
      fetchSubAdminInfo();
      fetchPresentations();
    }
  }, [session]);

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

  const sourcePresentations = presentations
    .filter(p => p.type === 'original')
    .map(mapPresentation);

  const deliveredPresentations = presentations
    .filter(p => p.type === 'revised')
    .map(mapPresentation);

  return (
    <DashboardLayout role="sub_admin">
      <div className="p-6">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold mb-2">Sub Admin Dashboard</h1>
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
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="source">Source Files ({sourcePresentations.length})</TabsTrigger>
            <TabsTrigger value="delivered">Delivered Files ({deliveredPresentations.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="source">
            {sourcePresentations.length === 0 ? (
              <div className="text-center py-4">No source presentations found</div>
            ) : (
              <PresentationList
                presentations={sourcePresentations}
                showUserInfo={true}
                onViewPresentation={(presentation) => {
                  const fileUrl = `${window.location.origin}${presentation.file_path}`;
                  window.open(fileUrl, "_blank");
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
                onViewPresentation={(presentation) => {
                  const fileUrl = `${window.location.origin}${presentation.file_path}`;
                  window.open(fileUrl, "_blank");
                }}
              />
            )}
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
} 