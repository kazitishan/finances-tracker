"use client";

import { useState } from "react";
import Dropdown from "@/components/dropdowns/Dropdown";
import { dueDates, formatCurrency, inputClasses, onlyDecimal, ordinal } from "@/lib/formUtils";
import { itemName } from "@/lib/itemNames";
import LoanDisbursementFields from "@/components/LoanDisbursementFields";
import MortgageContributionFields from "@/components/MortgageContributionFields";
import LoginFields from "@/components/LoginFields";
import Modal from "@/components/ui/Modal";
import { useSaveItem } from "@/components/useSaveItem";
import FormActions from "@/components/ui/FormActions";
import NotesField from "@/components/ui/NotesField";
import AffixInput from "@/components/ui/AffixInput";
import { isFederalStudentLoan, isMortgage, isSubsidized, mortgageSchedule } from "@/lib/loans";

const initialFormState = {
    name: "",
    type: "",
    otherType: "",
    provider: "",
    subsidy: "",
    repaymentStart: "",
    img: "",
    link: "",
    loginUsername: "",
    loginPassword: "",
    purchasePrice: "",
    downPayment: "",
    termYears: "",
    startDate: "",
    amountLoaned: "",
    interestRate: "",
    interestAmount: "",
    amountPaid: "",
    monthlyPayment: "",
    personalContribution: "",
    contributions: [],
    paymentMethod: "",
    paymentDay: "",
    disbursements: [],
    notes: "",
};

// `group` is the loan group the loan is in, if any. Its payment covers the loan, so the loan's own Monthly Payment,
// Payment Method and Payment Day are hidden (and kept, in case it leaves the group), and so are a mortgage's contributions.
function AddLoanModal({ isOpen, onClose, itemId, initialData, group, onSaved, onDelete }) {
    const [initialForm] = useState(() => (initialData ? { ...initialFormState, ...initialData } : initialFormState));
    const [form, setForm] = useState(initialForm);
    const { save, remove, requestClose, submitting, prompt } = useSaveItem({
        category: "loans", itemId, form, initialForm, onSaved, onDelete, onClose,
    });

    if (!isOpen) return null;

    function updateField(field, value) {
        setForm((prev) => {
            const next = { ...prev, [field]: value };
            // Subsidized/unsubsidized only applies to federal student loans, so drop it once the loan isn't one.
            if (!isFederalStudentLoan(next)) next.subsidy = "";
            if (!isSubsidized(next)) next.repaymentStart = "";
            return next;
        });
    }

    const mortgage = isMortgage(form);
    const estimatedPrincipal = mortgageSchedule(form)?.principalPaid;

    return (
        <Modal title={itemId ? "Edit Loan" : "Add Loan"} onClose={requestClose}>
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
                    <Dropdown
                        type="loan-type"
                        value={form.type}
                        otherValue={form.otherType}
                        onChange={(type) => updateField("type", type)}
                        onOtherChange={(otherType) => updateField("otherType", otherType)}
                    />
                </div>

                <div className="flex flex-col gap-1">
                    <span className="field-label">Provider</span>
                    <Dropdown
                        type="loan-provider"
                        value={form.provider}
                        onChange={(provider) => updateField("provider", provider)}
                        customLogo={form.img}
                        onCustomLogoChange={(img) => updateField("img", img)}
                    />
                </div>

                {isFederalStudentLoan(form) && (
                    <label className="flex flex-col gap-1">
                        <span className="field-label">Subsidized or Unsubsidized</span>
                        <select
                            className={inputClasses}
                            value={form.subsidy}
                            onChange={(e) => updateField("subsidy", e.target.value)}
                        >
                            <option value="">--</option>
                            <option value="subsidized">Subsidized</option>
                            <option value="unsubsidized">Unsubsidized</option>
                        </select>
                    </label>
                )}

                {isSubsidized(form) && (
                    <label className="flex flex-col gap-1">
                        <span className="field-label">Repayment Start Date</span>
                        <input
                            type="date"
                            className={inputClasses}
                            value={form.repaymentStart}
                            onChange={(e) => updateField("repaymentStart", e.target.value)}
                        />
                        <span className="text-xs text-[var(--muted)]">No interest builds up before this date.</span>
                    </label>
                )}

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
                    platform={form.provider}
                    username={form.loginUsername}
                    password={form.loginPassword}
                    onUsernameChange={(value) => updateField("loginUsername", value)}
                    onPasswordChange={(value) => updateField("loginPassword", value)}
                />

                {mortgage ? (
                    <>
                        <label className="flex flex-col gap-1">
                            <span className="field-label">Purchase Price</span>
                            <AffixInput
                                prefix="$"
                                value={form.purchasePrice}
                                onChange={(e) => updateField("purchasePrice", onlyDecimal(e.target.value))}
                            />
                        </label>

                        <label className="flex flex-col gap-1">
                            <span className="field-label">Down Payment</span>
                            <AffixInput
                                prefix="$"
                                value={form.downPayment}
                                onChange={(e) => updateField("downPayment", onlyDecimal(e.target.value))}
                            />
                        </label>
                    </>
                ) : (
                    <label className="flex flex-col gap-1">
                        <span className="field-label">Amount Loaned</span>
                        <AffixInput
                            prefix="$"
                            value={form.amountLoaned}
                            onChange={(e) => updateField("amountLoaned", onlyDecimal(e.target.value))}
                        />
                    </label>
                )}

                <label className="flex flex-col gap-1">
                    <span className="field-label">Interest Rate</span>
                    <AffixInput
                        suffix="%"
                        value={form.interestRate}
                        onChange={(e) => updateField("interestRate", onlyDecimal(e.target.value))}
                    />
                </label>

                {mortgage && (
                    <>
                        <label className="flex flex-col gap-1">
                            <span className="field-label">Loan Length (Years)</span>
                            <input
                                type="text"
                                className={inputClasses}
                                placeholder="30"
                                value={form.termYears}
                                onChange={(e) => updateField("termYears", onlyDecimal(e.target.value))}
                            />
                        </label>

                        <label className="flex flex-col gap-1">
                            <span className="field-label">Start Date</span>
                            <input
                                type="date"
                                className={inputClasses}
                                value={form.startDate}
                                onChange={(e) => updateField("startDate", e.target.value)}
                            />
                            <span className="field-hint">When your first payment was due.</span>
                        </label>
                    </>
                )}

                {!mortgage && (
                    <label className="flex flex-col gap-1">
                        <span className="field-label">Interest Amount</span>
                        <AffixInput
                            prefix="$"
                            value={form.interestAmount}
                            onChange={(e) => updateField("interestAmount", onlyDecimal(e.target.value))}
                        />
                    </label>
                )}

                <label className="flex flex-col gap-1">
                    <span className="field-label">{mortgage ? "Principal Paid" : "Amount Paid"}</span>
                    <AffixInput
                        prefix="$"
                        value={form.amountPaid}
                        onChange={(e) => updateField("amountPaid", onlyDecimal(e.target.value))}
                    />
                    {mortgage && (
                        <span className="field-hint">
                            {estimatedPrincipal === undefined
                                ? "What's gone toward the loan itself. Leave it blank to have it estimated from the price, rate, length and start date."
                                : form.amountPaid === ""
                                    ? `Left blank, it's estimated and kept up to date: ${formatCurrency(estimatedPrincipal)} so far.`
                                    : `Used instead of the estimate, ${formatCurrency(estimatedPrincipal)}. Clear it to have it kept up to date.`}
                        </span>
                    )}
                </label>

                {group ? (
                    <div className="flex flex-col gap-1">
                        <span className="field-label">Monthly Payment</span>
                        <span className="text-sm">
                            Paid with <span className="font-medium">{itemName("loan-groups", group)}</span>
                            {group.monthlyPayment && <> · {formatCurrency(group.monthlyPayment)} / mo</>}
                            {group.paymentDay && <> on the {ordinal(Number(group.paymentDay))}</>}
                        </span>
                        <span className="field-hint">Edit the group to change its payment, payment method or day, or to take this loan out of it.</span>
                    </div>
                ) : (
                    <>
                        <label className="flex flex-col gap-1">
                            <span className="field-label">{mortgage ? "Monthly Mortgage" : "Monthly Payment"}</span>
                            <AffixInput
                                prefix="$"
                                value={form.monthlyPayment}
                                onChange={(e) => updateField("monthlyPayment", onlyDecimal(e.target.value))}
                            />
                        </label>

                        {mortgage && <MortgageContributionFields loan={form} onChange={updateField} />}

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
                    </>
                )}

                {!mortgage && (
                    <LoanDisbursementFields
                        disbursements={form.disbursements}
                        onChange={(disbursements) => updateField("disbursements", disbursements)}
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

export default AddLoanModal;
