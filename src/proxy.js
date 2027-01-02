import { NextResponse } from "next/server";

const LOCAL_HOSTNAMES = ["localhost", "127.0.0.1", "[::1]"];

// `value` as a URL, or null if it isn't a valid one.
function parseUrl(value) {
    try {
        return new URL(value);
    } catch {
        return null;
    }
}

// Whether the request was made by the app itself, or by the user directly (typing the address, or a program like curl).
function isAllowed(request) {
    const host = request.headers.get("host");
    // A site can point its own domain at this computer, which would make its requests same-origin. Its name still
    // gives it away.
    if (!LOCAL_HOSTNAMES.includes(parseUrl(`http://${host}`)?.hostname)) return false;

    // Browsers set this themselves, and pages can't change it. "same-site" isn't enough: other ports on localhost
    // are the same site.
    const site = request.headers.get("sec-fetch-site");
    if (site && site !== "same-origin" && site !== "none") return false;

    // For browsers too old to send it. "null", from sandboxed pages, isn't a valid URL, so it's refused too.
    const origin = request.headers.get("origin");
    return !origin || parseUrl(origin)?.host === host;
}

// Keeps other websites, open in the same browser, from reading or changing the user's data through the API.
export function proxy(request) {
    if (isAllowed(request)) return NextResponse.next();
    return NextResponse.json({ error: "Requests from other sites aren't allowed" }, { status: 403 });
}

export const config = { matcher: "/api/:path*" };
