"use client";

import { useSession, signOut } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";

export default function Navigation() {
  const { data: session } = useSession();
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await signOut({ redirect: false });
      router.push("/auth/signin");
    } catch (error) {
      console.error("Error during logout:", error);
    }
  };

  if (!session?.user) {
    return null;
  }

  const getDashboardPath = () => {
    switch (session.user.role) {
      case "salesperson":
        return "/salesperson";
      case "sub_admin":
        return "/sub-admin";
      case "admin":
        return "/admin";
      case "super_admin":
        return "/super-admin";
      default:
        return "/";
    }
  };

  return (
    <nav className="bg-white shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative flex justify-between h-16">
          {/* Left side - AISSYST logo */}
          <div className="flex">
            <div className="flex-shrink-0 flex items-center">
              <Link href={getDashboardPath()} className="flex items-center gap-3">
                <Image
                  src="/assets/logos/aissyst_logo.png"
                  alt="Aissyst Logo"
                  width={150}
                  height={50}
                  className="h-10 w-auto"
                  priority
                />
                <div className="h-8 w-[1px] bg-gray-200"></div>
                <span className="text-xl font-bold text-[#f5a623]">
                  Presentation System
                </span>
              </Link>
            </div>
          </div>

          {/* Center - MADISON LOGIC logo */}
          <div className="absolute left-1/2 transform -translate-x-1/2 flex items-center">
            <Image
              src="/assets/logos/image.png"
              alt="Madison Logic Logo"
              width={100}
              height={25}
              className="h-6 w-auto"
              quality={100}
              priority
            />
          </div>

          {/* Right side - User info and logout */}
          <div className="flex items-center">
            <div className="ml-3 relative">
              <div className="flex items-center space-x-4">
                <span className="text-gray-700">
                  {session.user.name || session.user.email.split('@')[0]}
                </span>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500"
                >
                  Sign out
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
} 