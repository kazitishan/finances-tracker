"use client";

import { useState } from "react";
import LoginFields from "@/components/LoginFields";
import RecurringInvestmentFields from "@/components/RecurringInvestmentFields";
import { TypeFieldInputs } from "@/components/TypeFields";
import Modal from "@/components/ui/Modal";
import { useSaveItem } from "@/components/useSaveItem";
import { inputClasses } from "@/lib/formUtils";
import { allInvestmentFieldKeys, investmentTypeInfo } from "@/lib/investmentTypes";
import { withAllowedWeekday } from "@/lib/recurringInvestments";
import Dropdown, { brokers, cdProviders, investmentProviderType } from "@/components/dropdowns/Dropdown";
import FormActions from "@/components/ui/FormActions";
import NotesField from "@/components/ui/NotesField";

const initialFormState = {
    name: "",
    type: "",
    broker: "",
    img: "",
    link: "",
    loginUsername: "",
    loginPassword: "",
    ...Object.fromEntries(allInvestmentFieldKeys.map((key) => [key, ""])),
    recurringInvestments: [],
    notes: "",
};

function AddInvestmentAccountModal({ isOpen, onClose, itemId, initialData, onSaved, onDelete }) {
    const [initialForm] = useState(() => (initialData ? { ...initialFormState, ...initialData } : initialFormState));
    const [form, setForm] = useState(initialForm);
    const { save, remove, requestClose, submitting, prompt } = useSaveItem({
        category: "investment-accounts", itemId, form, initialForm, onSaved, onDelete, onClose,
    });

    if (!isOpen) return null;

    function updateField(field, value) {
        setForm((prev) => ({ ...prev, [field]: value }));
    }

    // Only a CD can be at one of the listed banks, so switching to another type clears it. One entered through "Other"
    // isn't on either list and is kept.
    function updateType(type) {
        setForm((prev) => {
            const isListed = cdProviders.some((provider) => provider.name === prev.broker);
            const fitsType = (type === "CD" ? cdProviders : brokers).some((provider) => provider.name === prev.broker);
            return {
                ...prev,
                type,
                broker: !isListed || fitsType ? prev.broker : "",
                recurringInvestments: prev.recurringInvestments.map((investment) => withAllowedWeekday(investment, type)),
            };
        });
    }

    const { providerLabel, fields, recurring } = investmentTypeInfo(form.type);
    const providerType = investmentProviderType(form.type);

    return (
        <Modal title={itemId ? "Edit Investment Account" : "Add Investment Account"} onClose={requestClose}>
            <div className="flex flex-col gap-4">
                <label className="flex flex-col gap-1">
                    <span className="field-label">Name</span>
                    <input
                        type="text"
                        className={inputClasses}
                        value={form.name}
                        onChange={(e) => updateField("name", e.target.value)}
                    />
                </label>

                <div className="flex flex-col gap-1">
                    <span className="field-label">Type</span>
                    <Dropdown type="investment-type" value={form.type} onChange={updateType} />
                </div>

                <div className="flex flex-col gap-1">
                    <span className="field-label">{providerLabel}</span>
                    <Dropdown
                        key={providerType}
                        type={providerType}
                        label={providerLabel.toLowerCase()}
                        value={form.broker}
                        onChange={(broker) => updateField("broker", broker)}
                        customLogo={form.img}
                        onCustomLogoChange={(img) => updateField("img", img)}
                    />
                </div>

                <label className="flex flex-col gap-1">
                    <span className="field-label">Link</span>
                    <input
                        type="url"
                        className={inputClasses}
                        value={form.link}
                        onChange={(e) => updateField("link", e.target.value)}
                    />
                </label>

                <LoginFields
                    platform={form.broker}
                    username={form.loginUsername}
                    password={form.loginPassword}
                    onUsernameChange={(value) => updateField("loginUsername", value)}
                    onPasswordChange={(value) => updateField("loginPassword", value)}
                />

                <TypeFieldInputs fields={fields} values={form} onChange={updateField} />

                {/* Ones added before switching to a type that doesn't take them still show, so they can be removed. */}
                {(recurring || form.recurringInvestments.length > 0) && (
                    <RecurringInvestmentFields
                        accountType={form.type}
                        investments={form.recurringInvestments}
                        onChange={(investments) => updateField("recurringInvestments", investments)}
                    />
                )}

                <NotesField value={form.notes} onChange={(notes) => updateField("notes", notes)} />

                {prompt || (
                    <FormActions
                        isEditing={Boolean(itemId)}
                        onSave={save}
                        onDelete={remove}
                        submitting={submitting}
                    />
                )}
            </div>
        </Modal>
    );
}

export default AddInvestmentAccountModal;
