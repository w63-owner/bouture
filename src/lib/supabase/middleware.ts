import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { sanitizeReturnTo } from "@/lib/auth/redirect";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Refresh the session — this is critical for keeping the JWT alive.
  // Do not remove this call; failing to do so will cause random logouts.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // Routes requiring full auth (exact match or any sub-path)
  const protectedRoutes = [
    "/donner",
    "/messages",
    "/profil",
  ];
  // Prefixes requiring auth (every path that starts with these)
  const protectedPrefixes = [
    "/collection/", // /collection/ajouter, /collection/[plantId], etc.
  ];

  const isProtected =
    protectedRoutes.some(
      (route) => pathname === route || pathname.startsWith(route + "/"),
    ) ||
    protectedPrefixes.some((prefix) => pathname.startsWith(prefix));

  if (isProtected && !user) {
    const url = request.nextUrl.clone();
    const returnTo = sanitizeReturnTo(
      `${pathname}${request.nextUrl.search}`,
    );
    url.pathname = "/auth/login";
    url.search = "";
    url.searchParams.set("returnTo", returnTo);
    return NextResponse.redirect(url);
  }

  const authRoutes = ["/auth/login", "/auth/signup"];
  const isAuthRoute = authRoutes.includes(pathname);

  if (isAuthRoute && user) {
    const url = request.nextUrl.clone();
    url.pathname = "/carte";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
