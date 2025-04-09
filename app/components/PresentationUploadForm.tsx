"use client";

import { useState } from "react";

interface PresentationUploadFormProps {
  onSubmit: (formData: FormData) => Promise<void>;
  isUploading: boolean;
  error: string | null;
  isSuperAdmin?: boolean;
  originalPresentationId?: number;
}

export default function PresentationUploadForm({
  onSubmit,
  isUploading,
  error,
  isSuperAdmin = false,
  originalPresentationId,
}: PresentationUploadFormProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [expectedDeliveryTime, setExpectedDeliveryTime] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !expectedDeliveryDate || !expectedDeliveryTime) {
      return;
    }

    // Combine date and time into a single datetime string
    const datetime = `${expectedDeliveryDate}T${expectedDeliveryTime}`;

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("expectedDeliveryDate", datetime);
    if (isSuperAdmin && originalPresentationId) {
      formData.append("originalPresentationId", originalPresentationId.toString());
    }

    await onSubmit(formData);
    setSelectedFile(null);
    setExpectedDeliveryDate("");
    setExpectedDeliveryTime("");
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-md mb-8">
      <h2 className="text-xl font-semibold mb-4">
        {isSuperAdmin ? "Upload Revised Presentation" : "Upload New Presentation"}
      </h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Select Presentation File (PPT/PDF)
          </label>
          <input
            type="file"
            accept=".ppt,.pptx,.pdf"
            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            className="block w-full text-sm text-gray-500
              file:mr-4 file:py-2 file:px-4
              file:rounded-md file:border-0
              file:text-sm file:font-semibold
              file:bg-blue-50 file:text-blue-700
              hover:file:bg-blue-100"
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Expected Delivery Date
            </label>
            <input
              type="date"
              value={expectedDeliveryDate}
              onChange={(e) => setExpectedDeliveryDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Expected Delivery Time
            </label>
            <input
              type="time"
              value={expectedDeliveryTime}
              onChange={(e) => setExpectedDeliveryTime(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
              required
            />
          </div>
        </div>
        {error && (
          <div className="text-red-600 text-sm">{error}</div>
        )}
        <button
          type="submit"
          disabled={isUploading}
          className="w-full bg-[#f5a623] text-white py-2 px-4 rounded-md hover:bg-[#d48c1c] disabled:bg-[#f5a623]/50"
        >
          {isUploading ? "Uploading..." : "Upload Presentation"}
        </button>
      </form>
    </div>
  );
} 