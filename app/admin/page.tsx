"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import DashboardLayout from "@/app/components/DashboardLayout";
import PresentationList from "@/app/components/PresentationList";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Presentation } from "@/app/types/presentation";

export default function AdminDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("source");
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/auth/signin");
    } else if (status === "authenticated" && session?.user?.role !== "admin") {
      router.push("/unauthorized");
    }
  }, [status, session, router]);

  useEffect(() => {
    const fetchPresentations = async () => {
      try {
        setLoading(true);
        const response = await fetch("/api/presentations/admin");
        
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
      fetchPresentations();
    }
  }, [session]);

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

  const sourcePresentations = presentations
    .filter(p => p.type === 'original')
    .sort((a, b) => new Date(a.expected_delivery_date).getTime() - new Date(b.expected_delivery_date).getTime());

  const deliveredPresentations = presentations
    .filter(p => p.type === 'revised')
    .sort((a, b) => new Date(b.upload_date).getTime() - new Date(a.upload_date).getTime());

  const allPresentations = [...presentations]
    .sort((a, b) => {
      if (a.type === 'original' && b.type === 'original') {
        return new Date(a.expected_delivery_date).getTime() - new Date(b.expected_delivery_date).getTime();
      } else if (a.type === 'revised' && b.type === 'revised') {
        return new Date(b.upload_date).getTime() - new Date(a.upload_date).getTime();
      } else {
        return a.type === 'original' ? -1 : 1;
      }
    });

  return (
    <DashboardLayout role="admin">
      <div className="p-6">
        <h1 className="text-2xl font-semibold mb-6">Admin Dashboard</h1>
        
        <Tabs defaultValue="source" className="w-full" onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="source">Source Files ({sourcePresentations.length})</TabsTrigger>
            <TabsTrigger value="delivered">Delivered Files ({deliveredPresentations.length})</TabsTrigger>
            <TabsTrigger value="all">All Files ({allPresentations.length})</TabsTrigger>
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

          <TabsContent value="all">
            {allPresentations.length === 0 ? (
              <div className="text-center py-4">No presentations found</div>
            ) : (
              <PresentationList
                presentations={allPresentations}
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