export interface Presentation {
  id: number;
  presentation_id: number;
  
  // Source file fields
  source_file_name: string;
  source_file_path: string;
  source_upload_date: string;
  source_uploaded_by: {
    user_id: number;
    username: string;
  };
  
  // Delivered file fields
  delivered_file_name?: string;
  delivered_file_path?: string;
  delivered_upload_date?: string;
  delivered_by?: {
    user_id: number;
    username: string;
  };
  
  expected_delivery_date: string;
  voice_note_path: string | null;
  end_client?: string | null;
  timezone?: string | null; // IANA timezone name, e.g., "Asia/Kolkata"
  status: string;
  notes?: string;
  comments?: Array<{
    comment_id: number;
    user_id: number;
    username: string;
    comment_text: string;
    created_at: string;
    file_type: 'source' | 'delivered';
  }>;
  salesperson: {
    username: string;
    email: string;
    department: string;
    region?: string;
  };
  
  // For backward compatibility during migration
  type?: 'original' | 'revised';
  file_name?: string;
  file_path?: string;
  upload_date?: string;
}