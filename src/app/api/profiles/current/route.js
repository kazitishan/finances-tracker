import { NextResponse } from "next/server";
import { currentProfileWithFire } from "@/lib/infoStore";
import { signIn, signOut } from "@/lib/profiles";

// Signs in to the profile with the body's `id`.
export async function PUT(request) {
    let body;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }
    if (!signIn(String(body?.id))) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(currentProfileWithFire());
}

export async function DELETE() {
    signOut();
    return NextResponse.json({ ok: true });
}
