"use client";

import { useRef, useState } from "react";
import ViewDataModal from "@/components/modals/ViewDataModal";
import { useToast } from "@/components/ToastProvider";
import { DownloadIcon, EyeIcon, UploadIcon } from "@/components/ui/icons";

// The Profile page's card for the signed-in profile's info.json: view it, download it, or replace it with another.
function DataCard() {
    const [viewing, setViewing] = useState(false);
    const fileInputRef = useRef(null);
    const showToast = useToast();

    async function handleImportFile(event) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;

        let data;
        try {
            data = JSON.parse(await file.text());
        } catch {
            showToast("That file isn't a valid info.json");
            return;
        }
        if (!window.confirm("This replaces all of this profile's data. Download a backup first if you're unsure. Continue?")) {
            return;
        }

        try {
            const res = await fetch("/api/import", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
            });
            if (!res.ok) {
                showToast("That file isn't a valid info.json");
                return;
            }
        } catch {
            showToast("Couldn't import");
            return;
        }
        showToast("Data imported");
        // Pages load their data on mount, so reload to show the imported data.
        setTimeout(() => window.location.reload(), 800);
    }

    return (
        <>
            <section className="card mt-6 p-5">
                <h2 className="font-semibold">Your Data</h2>
                <div className="text-sm text-muted">
                    This profile&apos;s data is saved in one file on this computer, including passwords and card numbers.
                    Importing a file replaces all of it.
                </div>

                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportFile}
                    className="hidden"
                />
                <div className="mt-4 flex gap-2">
                    <button type="button" onClick={() => setViewing(true)} className="btn btn-secondary">
                        <EyeIcon size={14} />
                        View My Data
                    </button>
                    <a
                        href="/api/download"
                        download="info.json"
                        onClick={() => showToast("Downloading info.json…")}
                        className="btn btn-secondary"
                    >
                        <DownloadIcon size={14} />
                        Download Data
                    </a>
                    <button type="button" onClick={() => fileInputRef.current?.click()} className="btn btn-secondary">
                        <UploadIcon size={14} />
                        Import Data
                    </button>
                </div>
            </section>

            {viewing && <ViewDataModal onClose={() => setViewing(false)} />}
        </>
    );
}

export default DataCard;
