"use client";

import { useState, useRef, useEffect, lazy, Suspense } from "react";
import { IconType } from "react-icons";

// Lazy load the icons
const FiMic = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiMic })));
const FiMicOff = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiMicOff })));
const FiPlay = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiPlay })));
const FiPause = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiPause })));
const FiSave = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiSave })));
const FiRotateCcw = lazy(() => import("react-icons/fi").then(mod => ({ default: mod.FiRotateCcw })));

interface VoiceRecorderProps {
  onRecordingComplete: (audioBlob: Blob) => void;
  presentationId?: number;
  existingVoiceNote?: string;
  onCancel?: () => void;
}

export default function VoiceRecorder({
  onRecordingComplete,
  presentationId,
  existingVoiceNote,
  onCancel,
}: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [audioURL, setAudioURL] = useState<string | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [currentAudioBlob, setCurrentAudioBlob] = useState<Blob | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/mp3" });
        const audioUrl = URL.createObjectURL(audioBlob);
        setAudioURL(audioUrl);
        setCurrentAudioBlob(audioBlob);
        setShowOptions(true);
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);

      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } catch (error) {
      console.error("Error accessing microphone:", error);
      alert("Error accessing microphone. Please ensure you have granted microphone permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
  };

  const togglePlayback = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        audioRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const handleSave = () => {
    if (currentAudioBlob) {
      onRecordingComplete(currentAudioBlob);
      setShowOptions(false);
      // Mark it as existing voice note to prevent cancel button from reappearing
      setAudioURL(URL.createObjectURL(currentAudioBlob));
    }
  };

  const handleRetake = () => {
    setAudioURL(null);
    setCurrentAudioBlob(null);
    setShowOptions(false);
  };

  const handleCancel = () => {
    // Always call onCancel if provided (to close the popup)
    if (onCancel) {
      onCancel();
    } else {
      // Reset state if no onCancel provided
      setAudioURL(null);
      setCurrentAudioBlob(null);
      setShowOptions(false);
    }
  };

  return (
    <Suspense fallback={<div>Loading...</div>}>
      <div className="space-y-6">
        <div className="flex flex-col items-center space-y-4">
          <div
            className={`w-24 h-24 rounded-full flex items-center justify-center transition-colors duration-300 ${
              isRecording ? "bg-red-500" : "bg-[#f5a623]"
            }`}
          >
            <Suspense fallback={<div className="w-12 h-12 bg-gray-200 rounded" />}>
              {isRecording ? (
                <FiMicOff className="w-12 h-12 text-white" />
              ) : (
                <FiMic className="w-12 h-12 text-white" />
              )}
            </Suspense>
          </div>

          <div className="flex items-center space-x-4">
            {!isRecording && !audioURL && !existingVoiceNote && !showOptions && (
              <button
                onClick={startRecording}
                className="px-6 py-2 bg-[#f5a623] text-white rounded-lg shadow-lg hover:bg-[#d48c1c] transition-colors"
              >
                Start Recording
              </button>
            )}
            {isRecording && (
              <button
                onClick={stopRecording}
                className="px-6 py-2 bg-gray-600 text-white rounded-lg shadow-lg hover:bg-gray-700 transition-colors"
              >
                Stop Recording
              </button>
            )}
          </div>

          {isRecording && (
            <div className="text-red-500 font-medium">
              Recording... {formatTime(recordingTime)}
            </div>
          )}
        </div>

        {/* Recording options after stopping recording */}
        {showOptions && audioURL && (
          <div className="mt-4 space-y-4">
            <div className="bg-gray-50 rounded-xl p-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">Preview</h3>
                <button
                  onClick={togglePlayback}
                  className="p-2 rounded-full bg-blue-500 text-white hover:bg-blue-600 transition-colors"
                >
                  <Suspense fallback={<div className="w-6 h-6 bg-gray-200 rounded" />}>
                    {isPlaying ? <FiPause className="w-6 h-6" /> : <FiPlay className="w-6 h-6" />}
                  </Suspense>
                </button>
              </div>
              <audio
                ref={audioRef}
                src={audioURL}
                onEnded={() => setIsPlaying(false)}
                className="w-full"
              />
            </div>
            
            <div className="flex justify-between items-center space-x-3">
              <button
                onClick={handleRetake}
                className="flex-1 px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition-colors flex items-center justify-center"
              >
                <Suspense fallback={<div className="w-5 h-5 mr-2" />}>
                  <FiRotateCcw className="w-5 h-5 mr-2" />
                </Suspense>
                Retake
              </button>
              <button
                onClick={handleSave}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors flex items-center justify-center"
              >
                <Suspense fallback={<div className="w-5 h-5 mr-2" />}>
                  <FiSave className="w-5 h-5 mr-2" />
                </Suspense>
                Save
              </button>
            </div>
          </div>
        )}

        {/* Display existing voice note or saved recording */}
        {!showOptions && (audioURL || existingVoiceNote) && (
          <div className="bg-gray-50 rounded-xl p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Preview</h3>
              <button
                onClick={togglePlayback}
                className="p-2 rounded-full bg-blue-500 text-white hover:bg-blue-600 transition-colors"
              >
                <Suspense fallback={<div className="w-6 h-6 bg-gray-200 rounded" />}>
                  {isPlaying ? <FiPause className="w-6 h-6" /> : <FiPlay className="w-6 h-6" />}
                </Suspense>
              </button>
            </div>
            <audio
              ref={audioRef}
              src={audioURL || existingVoiceNote}
              onEnded={() => setIsPlaying(false)}
              className="w-full"
            />
          </div>
        )}

        {/* Cancel button - always visible */}
        <div className="flex justify-center mt-4">
          <button
            onClick={handleCancel}
            className="px-6 py-2 bg-gray-300 text-gray-700 rounded-lg shadow-sm hover:bg-gray-400 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </Suspense>
  );
} 