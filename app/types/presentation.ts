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