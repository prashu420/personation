"use client";

import { ReactNode } from "react";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";

interface DashboardLayoutProps {
  children: ReactNode;
  role: "salesperson" | "sub_admin" | "admin" | "super_admin";
}

export default function DashboardLayout({ children, role }: DashboardLayoutProps) {
  const { data: session, status } = useSession();
  const router = useRouter();

  const handleSignOut = async () => {
    await signOut({ redirect: false });
    router.push("/auth/signin");
  };

  if (status === "loading") {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (status === "unauthenticated") {
    router.push("/auth/signin");
    return null;
  }

  if (session?.user?.role !== role) {
    router.push("/");
    return null;
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-100">
      {/* Navigation Bar */}
      <nav className="bg-white shadow-md shrink-0">
        <div className="w-full px-4">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-8">
              <div className="flex items-center gap-3">
                <Image
                  src="/assets/logos/aissyst_logo.png"
                  alt="Alssyst Logo"
                  width={150}
                  height={50}
                  className="h-10 w-auto"
                  priority
                />
                <div className="h-8 w-[1px] bg-gray-200"></div>
                <span className="text-xl font-bold text-[#f5a623]">
                  Presentation System
                </span>
              </div>
              <div className="flex items-center">
                <Link
                  href={`/${role}`}
                  className="text-gray-900 hover:text-[#f5a623] transition-colors duration-200 inline-flex items-center px-3 py-2 text-sm font-medium border-b-2 border-[#f5a623]"
                >
                  Dashboard
                </Link>
              </div>
            </div>
            
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-gray-600 font-medium">
                  {session?.user?.name}
                </span>
                {role === "super_admin" && (
                  <span className="text-[#f5a623] font-medium">
                    ({role})
                  </span>
                )}
              </div>
              <button
                onClick={handleSignOut}
                className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-[#f5a623] hover:bg-[#d48c1c] rounded-md transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#f5a623]"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  );
}