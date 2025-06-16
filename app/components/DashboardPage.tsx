import React, { useState, useEffect } from "react";
import { Presentation } from "../types/presentation";
import PresentationRowActions from "./PresentationRowActions";

function DashboardPage() {
  const [presentations, setPresentations] = useState<Presentation[]>([]);

  const fetchPresentations = async () => {
    // ...fetch logic...
    // setPresentations(fetchedData);
  };

  useEffect(() => {
    fetchPresentations();
  }, []);

  const handleAction = async (
    action: string,
    presentationId: number,
    comment?: string
  ) => {
    // ...existing logic for approve/request-changes...
    await fetchPresentations(); // Always refresh after action
  };

  return (
    <>
      {presentations.map((presentation: Presentation) => (
        <PresentationRowActions
          key={presentation.id}
          presentation={presentation}
          onAction={handleAction}
          onRefresh={fetchPresentations}
        />
      ))}
    </>
  );
}

export default DashboardPage;