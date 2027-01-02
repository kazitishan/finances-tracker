"use client";

import { useState } from "react";
import DataCard from "@/components/DataCard";
import { useProfile } from "@/components/ProfileProvider";
import { useToast } from "@/components/ToastProvider";
import DeleteProfileModal from "@/components/modals/DeleteProfileModal";
import { TrashIcon } from "@/components/ui/icons";
import PageHeader from "@/components/ui/PageHeader";
import { inputClasses } from "@/lib/formUtils";

export default function ProfilePage() {
  const { profile, saveProfile } = useProfile();
  // What's typed in the field, or null to show the saved name.
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savingFire, setSavingFire] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const showToast = useToast();

  const name = draft ?? profile?.name ?? "";

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await saveProfile({ name });
      setDraft(null);
      showToast("Profile saved");
    } catch {
      showToast("Couldn't save");
    } finally {
      setSaving(false);
    }
  }

  async function toggleFire() {
    const showFire = !profile.showFire;
    setSavingFire(true);
    try {
      await saveProfile({ showFire });
      showToast(showFire ? "FIRE page turned on" : "FIRE page turned off");
    } catch {
      showToast("Couldn't save");
    } finally {
      setSavingFire(false);
    }
  }

  return (
    <div>
      <PageHeader title="Profile" />

      {profile && (
        <form onSubmit={handleSubmit} className="card flex flex-col gap-4 p-5">
          <label className="flex flex-col gap-1">
            <span className="field-label">Name</span>
            <input
              type="text"
              autoComplete="name"
              className={inputClasses}
              value={name}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Your name"
            />
            {!name.trim() && <span className="field-hint">A name is required</span>}
          </label>
          <div className="flex justify-end">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving || !name.trim() || name.trim() === profile.name}
            >
              Save Changes
            </button>
          </div>
        </form>
      )}

      {profile && (
        <div className="card mt-6 flex items-center justify-between gap-4 p-5">
          <div>
            <h2 id="fire-label" className="font-semibold">FIRE Page</h2>
            <div id="fire-description" className="text-sm text-muted">
              Shows the FIRE (financial independence, retire early) flowchart in the navigation bar. Turning it off keeps
              your progress.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.showFire}
            aria-labelledby="fire-label"
            aria-describedby="fire-description"
            onClick={toggleFire}
            disabled={savingFire}
            className="switch"
          >
            <span className="switch-thumb" />
          </button>
        </div>
      )}

      {profile && <DataCard />}

      {profile && (
        <div className="card mt-6 flex items-center justify-between gap-4 p-5">
          <div>
            <h2 className="font-semibold">Delete Profile</h2>
            <div className="text-sm text-muted">Permanently deletes this profile and all of its data.</div>
          </div>
          <button type="button" onClick={() => setDeleting(true)} className="btn btn-danger shrink-0">
            <TrashIcon size={14} />
            Delete Profile
          </button>
        </div>
      )}

      {deleting && <DeleteProfileModal onClose={() => setDeleting(false)} />}
    </div>
  );
}
