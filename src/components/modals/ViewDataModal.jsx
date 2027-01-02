"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import Modal from "@/components/ui/Modal";
import { FolderOpenIcon } from "@/components/ui/icons";

// The contents of the signed-in profile's info.json, exactly as saved, and a button that shows the file on the
// user's computer. Mount it to open it, so it always loads the latest data.
function ViewDataModal({ onClose }) {
    const [contents, setContents] = useState(null);
    const [failed, setFailed] = useState(false);
    const showToast = useToast();

    useEffect(() => {
        fetch("/api/download")
            .then((res) => {
                if (!res.ok) throw new Error(`Load failed: ${res.status}`);
                return res.text();
            })
            .then(setContents)
            .catch(() => setFailed(true));
    }, []);

    async function openLocation() {
        try {
            const res = await fetch("/api/reveal-data", { method: "POST" });
            if (!res.ok) throw new Error(`Open failed: ${res.status}`);
        } catch {
            showToast("Couldn't open file location");
        }
    }

    return (
        <Modal title="My Data" onClose={onClose} wide>
            <div className="flex flex-col gap-4">
                <pre
                    tabIndex={0}
                    aria-label="Contents of info.json"
                    className="h-[60vh] overflow-auto rounded-lg border border-[var(--border)] bg-[var(--surface-hover)] p-4 font-mono text-xs leading-relaxed"
                >
                    {failed ? "Couldn't load your data" : contents ?? "Loading…"}
                </pre>
                <div className="flex justify-end">
                    <button type="button" onClick={openLocation} className="btn btn-secondary">
                        <FolderOpenIcon size={14} />
                        Open File Location
                    </button>
                </div>
            </div>
        </Modal>
    );
}

export default ViewDataModal;
