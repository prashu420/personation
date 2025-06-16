import type { AuthOptions, User } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { query } from "@/lib/db";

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
          throw new Error("Email and password are required");
        }

        try {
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
            throw new Error("No user found with this email");
          }

          const isValid = await bcrypt.compare(credentials.password, user.password);

          if (!isValid) {
            throw new Error("Invalid password");
          }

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
          console.error("Auth error:", error);
          return null;
        }
      }
    })
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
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
        session.user.id = parseInt(token.id as string, 10);
        session.user.role = token.role as string;
        session.user.department_id = token.department_id as number | null;
        session.user.region_id = token.region_id as number | null;
        session.user.department_name = token.department_name as string | null;
        session.user.region_name = token.region_name as string | null;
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
  secret: process.env.NEXTAUTH_SECRET
}; 