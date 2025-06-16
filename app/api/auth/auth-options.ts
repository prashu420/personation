import type { AuthOptions, User } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { query } from "@/lib/db";

declare module "next-auth" {
  interface User {
    id: number;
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
    user: User;
  }
}

export const authOptions: AuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          console.error("Missing credentials");
          return null;
        }

        try {
          console.log("Attempting to authenticate user:", credentials.email);
          
          // Log the database connection string (but mask the password for security)
          const connectionString = process.env.DATABASE_URL || '';
          const matches = connectionString.match(/postgresql:\/\/(.*?):(.*?)@(.*?):(\d+)\/(.*?)(?:\?.*)?$/);
          
          if (matches) {
            const [, user, , host] = matches;
            console.log("DB Connection Info:", `postgresql://${user}:***@${host}`);
          } else {
            console.log("Could not parse DB connection string");
          }
          
          const result = await query(
            `SELECT u.*, d.department_name as department_name, r.region_name as region_name 
             FROM users u 
             LEFT JOIN departments d ON u.department_id = d.department_id 
             LEFT JOIN regions r ON u.region_id = r.region_id 
             WHERE u.email = $1 AND u.is_active = true`,
            [credentials.email]
          );

          const user = result.rows[0];

          if (!user) {
            console.error("No user found with email:", credentials.email);
            return null;
          }

          const isValid = await bcrypt.compare(credentials.password, user.password);

          if (!isValid) {
            console.error("Invalid password for user:", credentials.email);
            return null;
          }

          console.log("User authenticated successfully:", credentials.email);

          return {
            id: user.user_id.toString(),
            user_id: user.user_id,
            email: user.email,
            name: user.username,
            role: user.role,
            department_id: user.department_id,
            region_id: user.region_id,
            department_name: user.department_name,
            region_name: user.region_name
          } as User;
        } catch (error) {
          console.error("Authentication error:", error);
          return null;
        }
      }
    })
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.user_id = user.user_id;
        token.name = user.name;
        token.role = user.role;
        token.department_id = user.department_id;
        token.region_id = user.region_id;
        token.department_name = user.department_name;
        token.region_name = user.region_name;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        // Convert token.id to number and set it as both id and user_id for compatibility
        const userId = parseInt(token.id as string);
        session.user.id = userId;
        session.user.user_id = userId; // Ensure user_id is also set
        
        // Set other user properties
        session.user.name = token.name as string;
        session.user.role = token.role as string;
        session.user.department_id = token.department_id as number | null;
        session.user.region_id = token.region_id as number | null;
        session.user.department_name = token.department_name as string | null;
        session.user.region_name = token.region_name as string | null;
        
        // Debug log to verify both ID fields are set
        console.log("Session user IDs set - id:", session.user.id, "user_id:", session.user.user_id);
      }
      return session;
    }
  },
  pages: {
    signIn: "/auth/signin"
  },
  session: {
    strategy: "jwt"
  },
  secret: process.env.NEXTAUTH_SECRET,
  debug: process.env.NODE_ENV === 'development'
}; 