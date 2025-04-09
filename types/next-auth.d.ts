import "next-auth";
import { JWT } from "next-auth/jwt";

declare module "next-auth" {
  interface User {
    id: string;
    user_id: number;
    email: string;
    name: string;
    role: string;
    department_id: number | null;
    region_id: number | null;
    department_name: string | null;
    region_name: string | null;
  }

  interface Session {
    user: User & {
      role: string;
      department_id: number | null;
      region_id: number | null;
      department_name: string | null;
      region_name: string | null;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role: string;
    department_id: number | null;
    region_id: number | null;
    department_name: string | null;
    region_name: string | null;
  }
} 