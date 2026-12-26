import { NextResponse } from "next/server";
import { currentProfileWithFire } from "@/lib/infoStore";
import { createProfile, listProfiles } from "@/lib/profiles";

export async function GET() {
    return NextResponse.json(listProfiles());
}

// Creates a profile and signs in to it.
export async function POST(request) {
    let body;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }
    if (!createProfile(body?.name)) {
        return NextResponse.json({ error: "A name is required" }, { status: 400 });
    }
    return NextResponse.json(currentProfileWithFire(), { status: 201 });
}
