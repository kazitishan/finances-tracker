"use client";

import { useState } from "react";
import Image from "next/image";
import { dueDates, formatCurrency, inputClasses, onlyDecimal } from "@/lib/formUtils";
import Modal from "@/components/ui/Modal";
import { useSaveItem } from "@/components/useSaveItem";
import FormActions from "@/components/ui/FormActions";
import NotesField from "@/components/ui/NotesField";
import AffixInput from "@/components/ui/AffixInput";
import Dropdown from "@/components/dropdowns/Dropdown";
import { amountRemaining } from "@/components/info/LoanInfo";
import { itemName } from "@/lib/itemNames";
import { groupsByLoan } from "@/lib/loans";

const initialFormState = {
    name: "",
    loans: [],
    monthlyPayment: "",
    paymentMethod: "",
    paymentDay: "",
    notes: "",
};

// Adds or edits a loan group: several loans paid with one monthly payment (see lib/loans.js). `loans` and
// `groups` are every loan and group on the page, so the form can offer the loans and say which are taken.
function AddLoanGroupModal({ isOpen, onClose, itemId, initialData, loans, groups, onSaved, onDelete }) {
    // Ids of loans deleted since the group was saved are dropped here, so the next save cleans them up.
    const [initialForm] = useState(() => {
        const form = initialData ? { ...initialFormState, ...initialData } : initialFormState;
        return { ...form, loans: form.loans.filter((id) => loans.some((loan) => loan.id === id)) };
    });
    const [form, setForm] = useState(initialForm);
    const { save, remove, requestClose, submitting, prompt } = useSaveItem({
        category: "loan-groups", itemId, form, initialForm, onSaved, onDelete, onClose,
    });

    if (!isOpen) return null;

    function updateField(field, value) {
        setForm((prev) => ({ ...prev, [field]: value }));
    }

    function toggleLoan(id) {
        // Kept in the page's loan order, whatever order they're ticked in.
        const selected = form.loans.includes(id) ? form.loans.filter((loanId) => loanId !== id) : [...form.loans, id];
        updateField("loans", loans.map((loan) => loan.id).filter((loanId) => selected.includes(loanId)));
    }

    // A loan already in another group can't be picked until it's taken out of that one.
    const otherGroups = groupsByLoan(loans, groups.filter((group) => group.id !== itemId));
    const ownPayments = loans
        .filter((loan) => form.loans.includes(loan.id))
        .reduce((sum, loan) => sum + (Number(loan.monthlyPayment) || 0), 0);

    return (
        <Modal title={itemId ? "Edit Loan Group" : "Add Loan Group"} onClose={requestClose}>
            <div className="flex flex-col gap-4">
                <label className="flex flex-col gap-1">
                    <span className="field-label">Name</span>
                    <input
                        type="text"
                        className={inputClasses}
                        value={form.name}
                        placeholder="e.g. Federal Student Loans"
                        onChange={(e) => updateField("name", e.target.value)}
                    />
                </label>

                <div className="flex flex-col gap-1">
                    <span className="field-label">Loans</span>
                    {loans.length === 0 ? (
                        <span className="field-hint">Add a loan first, then group it here.</span>
                    ) : (
                        <div className="flex flex-col">
                            {loans.map((loan) => {
                                const otherGroup = otherGroups.get(loan.id);
                                const remaining = amountRemaining(loan);
                                return (
                                    <label
                                        key={loan.id}
                                        className={`flex items-center gap-3 border-b border-[var(--border)] py-2 text-sm last:border-b-0 ${otherGroup ? "opacity-50" : "cursor-pointer"}`}
                                    >
                                        <input
                                            type="checkbox"
                                            className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                                            checked={form.loans.includes(loan.id)}
                                            disabled={Boolean(otherGroup)}
                                            onChange={() => toggleLoan(loan.id)}
                                        />
                                        <span className="logo-tile h-7 w-7 rounded-lg">
                                            {loan.img && (
                                                <Image src={loan.img} alt="" width={28} height={28} className="h-full w-full object-cover" />
                                            )}
                                        </span>
                                        <span className="min-w-0 flex-1 truncate">{itemName("loans", loan)}</span>
                                        <span className="shrink-0 text-muted tabular-nums">
                                            {otherGroup
                                                ? `In ${itemName("loan-groups", otherGroup)}`
                                                : remaining !== null ? `${formatCurrency(remaining)} left` : null}
                                        </span>
                                    </label>
                                );
                            })}
                        </div>
                    )}
                </div>

                <label className="flex flex-col gap-1">
                    <span className="field-label">Monthly Payment</span>
                    <AffixInput
                        prefix="$"
                        inputMode="decimal"
                        value={form.monthlyPayment}
                        onChange={(e) => updateField("monthlyPayment", onlyDecimal(e.target.value))}
                    />
                    <span className="field-hint">
                        One payment that goes toward every loan in the group, in place of their own monthly payments.
                        {ownPayments > 0 && ` Their own add up to ${formatCurrency(ownPayments)}.`}
                    </span>
                </label>

                <div className="flex flex-col gap-1">
                    <span className="field-label">Payment Method</span>
                    <Dropdown
                        type="bank-account"
                        value={form.paymentMethod}
                        onChange={(accountId) => updateField("paymentMethod", accountId)}
                    />
                </div>

                <label className="flex flex-col gap-1">
                    <span className="field-label">Payment Day</span>
                    <select
                        className={inputClasses}
                        value={form.paymentDay}
                        onChange={(e) => updateField("paymentDay", e.target.value)}
                    >
                        <option value="">--</option>
                        {dueDates.map((dueDate) => (
                            <option key={dueDate.value} value={dueDate.value}>
                                {dueDate.label.replace(" of every month", "")}
                            </option>
                        ))}
                    </select>
                </label>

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

export default AddLoanGroupModal;
