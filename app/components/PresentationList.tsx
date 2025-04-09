"use client";

import { useState, lazy, Suspense, useEffect } from "react";
import VoiceRecorder from "./VoiceRecorder";
import { IconType } from "react-icons";
import { Button } from "@/components/ui/button";

// Lazy load the icons
const FiFile = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiFile })));
const FiMic = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiMic })));
const FiPlay = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiPlay })));
const FiPause = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiPause })));
const FiUpload = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiUpload })));
const FiEye = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiEye })));
const FiX = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiX })));

export interface Presentation {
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

interface PresentationListProps {
  presentations: Presentation[];
  showUserInfo?: boolean;
  onViewPresentation: (presentation: Presentation) => void;
  isSuperAdmin?: boolean;
  onUploadRevised?: (presentationId: number, file: File) => Promise<void>;
  isRevisedView?: boolean;
}

interface AudioPlayerState {
  isPlaying: boolean;
  presentationId: number | null;
  audio: HTMLAudioElement | null;
}

export default function PresentationList({ 
  presentations, 
  showUserInfo = false, 
  onViewPresentation,
  isSuperAdmin = false,
  onUploadRevised
}: PresentationListProps) {
  const [audioPlayer, setAudioPlayer] = useState<AudioPlayerState>({
    isPlaying: false,
    presentationId: null,
    audio: null
  });

  const getFullPath = (relativePath: string) => {
    // Remove any leading slashes to avoid double slashes
    const cleanPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
    return `${window.location.origin}/${cleanPath}`;
  };

  const handlePlayVoiceNote = async (voiceNotePath: string, presentationId: number) => {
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
      const audio = new Audio(fullPath);
      
      audio.onended = () => {
        setAudioPlayer({ isPlaying: false, presentationId: null, audio: null });
      };

      audio.onerror = (e) => {
        console.error('Audio error:', e);
        alert('Error playing voice note. The file might not exist or be inaccessible.');
        setAudioPlayer({ isPlaying: false, presentationId: null, audio: null });
      };
      
      await audio.play();
      setAudioPlayer({ isPlaying: true, presentationId, audio });
    } catch (error) {
      console.error('Error playing voice note:', error);
      alert('Error playing voice note. Please try again.');
    }
  };

  const handleViewFile = (presentation: Presentation) => {
    try {
      const fullPath = getFullPath(presentation.file_path);
      window.open(fullPath, '_blank');
    } catch (error) {
      console.error('Error opening file:', error);
      alert('Error opening file. The file might not exist or be inaccessible.');
    }
  };

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">#</th>
            {showUserInfo && (
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Salesperson
              </th>
            )}
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">File Name</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              {presentations[0]?.type === 'original' ? 'Expected Delivery Date/Time' : 'Delivery Date/Time'}
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Voice Note</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {presentations.map((presentation, index) => (
            <tr key={presentation.id}>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{index + 1}</td>
              {showUserInfo && (
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="text-sm text-gray-900">{presentation.salesperson?.username}</div>
                  <div className="text-sm text-gray-500">{presentation.salesperson?.department}</div>
                </td>
              )}
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{presentation.file_name}</td>
              <td className="px-6 py-4 whitespace-nowrap">
                <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                  presentation.type === 'original' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'
                }`}>
                  {presentation.type === 'original' ? 'Source' : 'Delivered'}
                </span>
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {presentation.type === 'original' 
                  ? new Date(presentation.expected_delivery_date).toLocaleString()
                  : new Date(presentation.upload_date).toLocaleString()}
              </td>
              <td className="px-6 py-4 whitespace-nowrap">
                {presentation.voice_note_path ? (
                  <button
                    onClick={() => handlePlayVoiceNote(presentation.voice_note_path!, presentation.id)}
                    className="text-blue-600 hover:text-blue-900"
                  >
                    <Suspense fallback={<div>Loading...</div>}>
                      {audioPlayer.isPlaying && audioPlayer.presentationId === presentation.id ? (
                        <FiPause className="w-5 h-5" />
                      ) : (
                        <FiPlay className="w-5 h-5" />
                      )}
                    </Suspense>
                  </button>
                ) : (
                  <span className="text-gray-400">No voice note</span>
                )}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                <div className="flex items-center space-x-4">
                  <button
                    onClick={() => handleViewFile(presentation)}
                    className="text-blue-600 hover:text-blue-900 flex items-center gap-1"
                  >
                    <Suspense fallback={<div>Loading...</div>}>
                      <FiEye className="w-4 h-4" />
                    </Suspense>
                    View
                  </button>
                  {isSuperAdmin && presentation.type === 'original' && onUploadRevised && (
                    <div className="relative">
                      <input
                        type="file"
                        id={`file-upload-${presentation.id}`}
                        className="hidden"
                        accept=".ppt,.pptx,.pdf"
                        onChange={(e) => {
                          if (e.target.files?.[0]) {
                            onUploadRevised(presentation.id, e.target.files[0]);
                            e.target.value = ''; // Reset the input
                          }
                        }}
                      />
                      <label
                        htmlFor={`file-upload-${presentation.id}`}
                        className="cursor-pointer text-blue-600 hover:text-blue-900 flex items-center gap-1"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clipRule="evenodd" />
                        </svg>
                        Upload
                      </label>
                    </div>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}