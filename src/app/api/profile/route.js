import { NextResponse } from "next/server";
import { currentProfileWithFire, setFireStatus } from "@/lib/infoStore";
import { currentProfile, deleteCurrentProfile, renameCurrentProfile } from "@/lib/profiles";

// The signed-in profile, or null if no one is signed in.
export async function GET() {
    return NextResponse.json(currentProfileWithFire());
}

// Changes the signed-in profile's name (in router.json), whether it shows the FIRE page (`showFire`, saved as
// fire.status in its info.json), or both. Nothing is written unless everything sent is valid.
export async function PUT(request) {
    let body;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }
    const { name, showFire } = body ?? {};
    const valid = currentProfile()
        && (name !== undefined || showFire !== undefined)
        && (showFire === undefined || typeof showFire === "boolean")
        && (name === undefined || renameCurrentProfile(name));
    if (!valid) {
        return NextResponse.json({ error: "Not a valid profile" }, { status: 400 });
    }
    if (showFire !== undefined) setFireStatus(showFire);
    return NextResponse.json(currentProfileWithFire());
}

// Deletes the signed-in profile and all of its data. The body's `name` must match the profile's name.
export async function DELETE(request) {
    let body;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }
    if (!deleteCurrentProfile(body?.name)) {
        return NextResponse.json({ error: "The name doesn't match the signed-in profile" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
}
