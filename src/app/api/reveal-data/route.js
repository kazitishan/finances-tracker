import { NextResponse } from "next/server";
import { revealInfo } from "@/lib/infoStore";

// Shows the signed-in profile's info.json in Finder, File Explorer or the like. The server runs on the user's own
// computer, so that's where it opens. Nothing from the request is used.
export async function POST() {
    try {
        await revealInfo();
    } catch {
        return NextResponse.json({ error: "Couldn't open the file's location" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
}
