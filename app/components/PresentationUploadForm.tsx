"use client";

import { useState, useEffect, ChangeEvent, useRef } from "react";
import { useSession } from "next-auth/react";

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
  const { data: session } = useSession();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");
  const [expectedDeliveryTime, setExpectedDeliveryTime] = useState("");
  const [notes, setNotes] = useState("");
  const [endClient, setEndClient] = useState("");
  const [selectedTimezone, setSelectedTimezone] = useState("");
  const [formErrors, setFormErrors] = useState<{[key: string]: string}>({});
  
  // Ref for the date and time input elements
  const dateInputRef = useRef<HTMLInputElement>(null);
  const timeInputRef = useRef<HTMLInputElement>(null);
  
  // Timezones with IANA names and user-friendly labels
  const timezones = [
    { value: 'Asia/Kolkata', label: 'India (IST, +5:30) - Asia/Kolkata' },
    { value: 'America/New_York', label: 'US Eastern (EDT, -4:00) - America/New_York' },
    { value: 'America/Chicago', label: 'US Central (CDT, -5:00) - America/Chicago' },
    { value: 'America/Denver', label: 'US Mountain (MDT, -6:00) - America/Denver' },
    { value: 'America/Los_Angeles', label: 'US Pacific (PDT, -7:00) - America/Los_Angeles' },
    { value: 'Europe/London', label: 'UK (GMT/BST) - Europe/London' },
    { value: 'Europe/Berlin', label: 'Central Europe (CET/CEST) - Europe/Berlin' },
    { value: 'Africa/Johannesburg', label: 'South Africa (SAST, +2:00) - Africa/Johannesburg' },
    { value: 'Africa/Nairobi', label: 'East Africa (EAT, +3:00) - Africa/Nairobi' },
    { value: 'Europe/Moscow', label: 'Moscow (MSK, +3:00) - Europe/Moscow' },
    { value: 'Asia/Singapore', label: 'Singapore (SGT, +8:00) - Asia/Singapore' },
    { value: 'Asia/Shanghai', label: 'China (CST, +8:00) - Asia/Shanghai' },
    { value: 'Asia/Tokyo', label: 'Japan (JST, +9:00) - Asia/Tokyo' },
    { value: 'Australia/Sydney', label: 'Australia Eastern (AEST/AEDT) - Australia/Sydney' },
    { value: 'Pacific/Auckland', label: 'New Zealand (NZST/NZDT) - Pacific/Auckland' },
    // Add more as needed, ensuring 'value' is a valid IANA timezone name
  ];
  
  // Set default timezone based on browser's timezone
  useEffect(() => {
    // Get browser's IANA timezone name
    const browserIanaTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    
    // Find the matching timezone in our list or default to the first one
    const matchingTimezone = timezones.find(tz => tz.value === browserIanaTimezone);
    if (matchingTimezone) {
      setSelectedTimezone(matchingTimezone.value);
    } else if (timezones.length > 0) {
      setSelectedTimezone(timezones[0].value); // Default to the first in the list if browser's is not found
      console.warn(`Browser timezone '${browserIanaTimezone}' not in predefined list. Defaulting to ${timezones[0].label}`);
    }
  }, []);

  const handleCancelUpload = () => {
    // Reset form fields
    setSelectedFile(null);
    setSelectedFileName('');
    setExpectedDeliveryDate('');
    setExpectedDeliveryTime('');
    setNotes('');
    setEndClient('');
    // If using a callback from parent to close the form
    // This would typically be passed in from parent component
  };

  const validateForm = () => {
    const newErrors: {[key: string]: string} = {};
    
    if (!selectedFile) {
      newErrors.file = 'Please select a presentation file';
    }
    
    if (!expectedDeliveryDate) {
      newErrors.date = 'Please select a delivery date';
    }
    
    if (!expectedDeliveryTime) {
      newErrors.time = 'Please select a delivery time';
    }
    
    if (!selectedTimezone) {
      newErrors.timezone = 'Please select a timezone';
    }
    
    if (!endClient) {
      newErrors.endClient = 'Please enter the end client';
    }
    
    setFormErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); // Always prevent default to ensure our validation runs
    
    // Log current component state
    const formState = {
      selectedFile: selectedFile ? selectedFile.name : 'none',
      expectedDeliveryDate,
      expectedDeliveryTime,
      notes,
      endClient,
      selectedTimezone
    };
    
    console.log('Form submission started with state:', formState);
    
    // Always run validation and update error messages
    const isValid = validateForm();
    
    // If validation fails, don't proceed
    if (!isValid) {
      console.error('Form validation failed:', formErrors);
      return;
    }
    
    // Validate timezone is selected
    if (!selectedTimezone) {
      console.error('No timezone selected');
      return;
    }

    try {
      // Construct the local datetime string (YYYY-MM-DDTHH:mm:ss)
      const datePart = new Date(expectedDeliveryDate);
      const [hours, minutes] = expectedDeliveryTime.split(':');

      // Set the time on the date object
      datePart.setHours(parseInt(hours, 10));
      datePart.setMinutes(parseInt(minutes, 10));
      datePart.setSeconds(0);
      datePart.setMilliseconds(0);

      // Format to YYYY-MM-DDTHH:MM:SS
      const year = datePart.getFullYear();
      const month = (datePart.getMonth() + 1).toString().padStart(2, '0');
      const day = datePart.getDate().toString().padStart(2, '0');
      const h = datePart.getHours().toString().padStart(2, '0');
      const m = datePart.getMinutes().toString().padStart(2, '0');
      const s = datePart.getSeconds().toString().padStart(2, '0');
      const localDateTimeString = `${year}-${month}-${day}T${h}:${m}:${s}`;

      // Ensure we have a timezone
      const ianaTimezoneName = selectedTimezone || timezones[0]?.value || '';
      if (!ianaTimezoneName) {
        throw new Error('No timezone selected and no default available!');
      }

      // Create form data and append all fields
      const formData = new FormData();
      
      // Log all values before appending
      console.log('--- Values to be sent ---');
      console.log('file:', selectedFile ? selectedFile.name : 'none');
      console.log('expectedDeliveryDate:', localDateTimeString);
      console.log('timezone:', ianaTimezoneName);
      console.log('notes:', notes);
      console.log('endClient:', endClient);
      console.log('-------------------------');
      
      // Add file first (important for FormData) - ensure it's not null
      if (selectedFile) {
        formData.append('file', selectedFile);
      } else {
        throw new Error('No file selected');
      }
      
      // Add all other fields
      formData.append('expectedDeliveryDate', localDateTimeString);
      formData.append('timezone', ianaTimezoneName);
      formData.append('notes', notes);
      formData.append('endClient', endClient);
      
      // Add super admin fields if applicable
      if (isSuperAdmin && originalPresentationId) {
        const originalId = originalPresentationId.toString();
        formData.append('originalPresentationId', originalId);
        console.log('originalPresentationId:', originalId);
      }
      
      // Log the form data being sent
      console.log('--- Form Data Being Sent ---');
      const formDataEntries = Array.from(formData.entries());
      // Log all form data entries before submission for final verification
      console.log("Frontend handleSubmit: Final FormData check before fetch:");
      console.log("Frontend handleSubmit: ianaTimezoneName state:", ianaTimezoneName);
      console.log("Frontend handleSubmit: endClient state:", endClient);
      // @ts-ignore
      for (const [key, value] of formData.entries()) {
        if (value instanceof File) {
          console.log(`  ${key}: File - ${value.name}, Size: ${value.size}, Type: ${value.type}`);
        } else {
          console.log(`  ${key}: ${value} (Type: ${typeof value})`);
        }
      }

      // Verify form data has all required fields
      const requiredFields = ['file', 'expectedDeliveryDate', 'timezone'];
      const missingFieldsInFormData = requiredFields.filter(field => !formData.has(field));
      if (missingFieldsInFormData.length > 0) {
        // Added "CLIENT ERROR" prefix for clarity in logs
        console.error(`CLIENT ERROR: Missing required fields in FormData before submit: ${missingFieldsInFormData.join(', ')}`);
        // Optionally, you might want to prevent submission here or show an error to the user
        // For now, just logging the error and allowing submission to proceed for debugging backend.
        // throw new Error(`CLIENT ERROR: Missing required fields in FormData before submit: ${missingFieldsInFormData.join(', ')}`);
      } else {
        console.log("CLIENT INFO: All required fields (file, expectedDeliveryDate, timezone) ARE in FormData.");
      }

      // Explicitly check and log 'endClient'
      if (formData.has('endClient')) {
        console.log("CLIENT INFO: 'endClient' field IS in FormData. Value:", formData.get('endClient'));
      } else {
        console.warn("CLIENT WARN: 'endClient' field is NOT in FormData. Current state value for endClient was:", endClient);
      }
      
      // Explicitly check and log 'notes' as a working reference
      if (formData.has('notes')) {
        console.log("CLIENT INFO: 'notes' field IS in FormData. Value:", formData.get('notes'));
      } else {
        // This case should ideally not happen if notes are being sent
        console.warn("CLIENT WARN: 'notes' field is NOT in FormData. Current state value for notes was:", notes);
      }

      // Determine API endpoint based on role - aligning with potential admin-specific route
      // The session object should be available in this component's scope if using useSession()
      const apiEndpoint = session?.user?.role === 'admin' || session?.user?.role === 'sub_admin' ? '/api/presentations/admin' : '/api/presentations';
      console.log(`Frontend handleSubmit: Submitting to API endpoint: ${apiEndpoint}`);

      // Submit the form
      await onSubmit(formData);
      
      // Reset form on success
      setSelectedFile(null);
      setSelectedFileName('');
      setExpectedDeliveryDate('');
      setExpectedDeliveryTime('');
      setNotes('');
      setEndClient('');
    } catch (error) {
      console.error('Error during form submission:', error);
      // You might want to show an error message to the user here
    }
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-md mb-8">
      <h2 className="text-xl font-semibold mb-4">
        {isSuperAdmin ? "Upload Revised Presentation" : "Upload New Presentation"}
      </h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            <span className={formErrors.file ? 'text-red-500 font-semibold' : ''}>Select Presentation File (PPT/PDF)</span>
            <span className="text-red-500">*</span>
          </label>
          {selectedFileName ? (
            <div className={`flex items-center space-x-2 p-2 border ${formErrors.file ? 'border-red-500' : 'border-gray-300'} rounded-md`}>
              <span className="flex-1 text-sm truncate">{selectedFileName}</span>
              <button 
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  setSelectedFileName("");
                  // Add error if file is removed
                  setFormErrors({...formErrors, file: 'Please select a presentation file'});
                }}
                className="text-xs text-red-500 hover:text-red-700"
              >
                Remove
              </button>
            </div>
          ) : (
            <div className={formErrors.file ? 'border-2 border-red-500 rounded-md p-1' : ''}>
              <input
                type="file"
                accept=".ppt,.pptx,.pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setSelectedFile(file);
                    setSelectedFileName(file.name);
                    // Clear error when file is selected
                    setFormErrors({...formErrors, file: ''});
                  }
                }}
                className="block w-full text-sm text-gray-500
                  file:mr-4 file:py-2 file:px-4
                  file:rounded-md file:border-0
                  file:text-sm file:font-semibold
                  file:bg-blue-50 file:text-blue-700
                  hover:file:bg-blue-100"
                required={!selectedFileName}
              />
            </div>
          )}
          {formErrors.file && <p className="text-red-500 text-xs mt-1">{formErrors.file}</p>}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <span className={formErrors.date ? 'text-red-500 font-semibold' : ''}>Expected Delivery Date</span>
              <span className="text-red-500">*</span>
            </label>
            <div 
              className={`relative w-full cursor-pointer ${formErrors.date ? 'border-2 border-red-500 rounded-md' : ''}`}
              onClick={() => {
                if (dateInputRef.current) {
                  dateInputRef.current.focus();
                  dateInputRef.current.click();
                  try {
                    dateInputRef.current.showPicker();
                  } catch (error) {
                    console.log('Date picker not supported in this browser, using fallback');
                  }
                }
              }}
            >
              <input
                ref={dateInputRef}
                type="date"
                required
                value={expectedDeliveryDate}
                onChange={(e) => {
                  setExpectedDeliveryDate(e.target.value);
                  if (e.target.value) {
                    setFormErrors({...formErrors, date: ''});
                  }
                }}
                className={`w-full px-3 py-2 border ${formErrors.date ? 'border-red-500' : 'border-gray-300'} rounded-md cursor-pointer`}
              />
              {formErrors.date && <p className="text-red-500 text-xs mt-1">{formErrors.date}</p>}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <span className={formErrors.time ? 'text-red-500 font-semibold' : ''}>Expected Delivery Time</span>
              <span className="text-red-500">*</span>
            </label>
            <div 
              className={`relative w-full cursor-pointer ${formErrors.time ? 'border-2 border-red-500 rounded-md' : ''}`}
              onClick={() => {
                if (timeInputRef.current) {
                  timeInputRef.current.focus();
                  timeInputRef.current.click();
                  try {
                    timeInputRef.current.showPicker();
                  } catch (error) {
                    console.log('Time picker not supported in this browser, using fallback');
                  }
                }
              }}
            >
              <input
                ref={timeInputRef}
                type="time"
                required
                value={expectedDeliveryTime}
                onChange={(e) => {
                  setExpectedDeliveryTime(e.target.value);
                  if (e.target.value) {
                    setFormErrors({...formErrors, time: ''});
                  }
                }}
                className={`w-full px-3 py-2 border ${formErrors.time ? 'border-red-500' : 'border-gray-300'} rounded-md cursor-pointer`}
              />
              {formErrors.time && <p className="text-red-500 text-xs mt-1">{formErrors.time}</p>}
            </div>
          </div>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            <span className={formErrors.timezone ? 'text-red-500 font-semibold' : ''}>Timezone</span>
            <span className="text-red-500">*</span>
          </label>
          <select
            value={selectedTimezone}
            onChange={(e) => {
              setSelectedTimezone(e.target.value);
              if (e.target.value) {
                setFormErrors({...formErrors, timezone: ''});
              }
            }}
            className={`mt-1 block w-full rounded-md ${formErrors.timezone ? 'border-red-500' : 'border-gray-300'} shadow-sm focus:border-blue-500 focus:ring-blue-500`}
            required
          >
            {timezones.map((timezone) => (
              <option key={timezone.value} value={timezone.value}>
                {timezone.label}
              </option>
            ))}
          </select>
        </div>
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            <span className={`font-semibold ${formErrors.endClient ? 'text-red-500' : 'text-blue-600'}`}>End Client</span>
            <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={endClient}
            onChange={(e) => {
              setEndClient(e.target.value);
              if (e.target.value) {
                setFormErrors({...formErrors, endClient: ''});
              }
            }}
            className={`block w-full px-4 py-3 border-2 ${formErrors.endClient ? 'border-red-500' : 'border-blue-300'} rounded-md shadow-sm focus:border-blue-500 focus:ring-blue-500 text-base`}
            placeholder="Enter end client name"
            required
            style={{ display: 'block', visibility: 'visible' }}
          />
          {formErrors.endClient && <p className="text-red-500 text-xs mt-1">{formErrors.endClient}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Notes <span className="text-gray-400 text-xs">(Optional)</span>
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
            rows={3}
            placeholder="Add any notes or instructions here..."
          />
        </div>
        


      <div className="mt-8 flex justify-center gap-4">
        <button
          type="button"
          onClick={handleCancelUpload}
          className="px-6 py-2 bg-gray-300 hover:bg-gray-400 rounded-md text-gray-800 font-medium"
          disabled={isUploading}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="px-6 py-2 bg-blue-600 hover:bg-blue-700 rounded-md text-white font-medium"
          disabled={isUploading}
        >
          {isUploading ? "Uploading..." : "Upload Presentation"}
        </button>
      </div>
    </form>
  </div>
);
} 