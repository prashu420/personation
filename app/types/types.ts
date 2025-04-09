export interface User {
  id: number;
  username: string;
  name?: string;
  email: string;
  role: 'salesperson' | 'sub_admin' | 'admin' | 'super_admin';
  department_id: number | null;
  region_id: number | null;
  department_name?: string;
  region_name?: string;
  is_active: boolean;
}

export interface Department {
  id: number;
  name: string;
}

export interface Region {
  id: number;
  name: string;
  department_id: number;
} 