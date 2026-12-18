import { NextResponse, type NextRequest } from "next/server";

// Vérification rapide : sans cookie de session, on renvoie vers la connexion.
// La validité réelle de la session est contrôlée côté serveur (lib/auth.ts).
export function proxy(req: NextRequest) {
  if (!req.cookies.get("mm_session")) {
    const url = new URL("/login", req.url);
    if (req.nextUrl.pathname !== "/") url.searchParams.set("suite", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|design|_next|favicon|icon|apple-icon|api/health).*)"],
};
