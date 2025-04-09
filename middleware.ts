import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

export default withAuth(
  function middleware(req) {
    const token = req.nextauth.token;
    const path = req.nextUrl.pathname;

    // Allow access to sign-in page
    if (path === "/auth/signin") {
      // If user is already logged in, redirect to their dashboard
      if (token) {
        const role = token.role as string;
        const dashboardPath = `/${role.replace("_", "-")}`;
        return NextResponse.redirect(new URL(dashboardPath, req.url));
      }
      return NextResponse.next();
    }

    // If user is not logged in, redirect to signin
    if (!token) {
      return NextResponse.redirect(new URL("/auth/signin", req.url));
    }

    // Get the base path (e.g., /salesperson, /admin, etc.)
    const basePath = path.split("/")[1];

    // Define role-based paths
    const rolePaths = {
      salesperson: "/salesperson",
      sub_admin: "/sub-admin",
      admin: "/admin",
      super_admin: "/super-admin"
    };

    // If user is trying to access a role-specific path
    if (Object.values(rolePaths).includes(`/${basePath}`)) {
      // Check if user has access to this path
      const userRole = token.role as keyof typeof rolePaths;
      const userPath = rolePaths[userRole];

      // If user is trying to access a path that doesn't match their role
      if (`/${basePath}` !== userPath) {
        // Redirect to their role-specific dashboard
        return NextResponse.redirect(new URL(userPath, req.url));
      }
    }

    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token, req }) => {
        // Allow access to sign-in page
        if (req.nextUrl.pathname === "/auth/signin") {
          return true;
        }
        return !!token;
      },
    },
  }
);

export const config = {
  matcher: [
    "/salesperson/:path*",
    "/admin/:path*",
    "/sub-admin/:path*",
    "/super-admin/:path*",
    "/auth/signin",
  ],
}; 