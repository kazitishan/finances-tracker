"use client";

import AffixInput from "@/components/ui/AffixInput";
import { PlusIcon, XIcon } from "@/components/ui/icons";
import { formatCurrency, inputClasses, onlyDecimal } from "@/lib/formUtils";
import { mortgageCoverage } from "@/lib/loans";

const emptyContribution = { name: "", amount: "" };

// Edits who covers a mortgage's monthly payment: the user's own contribution, and a list of the other people or
// ways (a partner, rent from a tenant) that cover the rest. `onChange(field, value)` updates the loan's form.
function MortgageContributionFields({ loan, onChange }) {
    const { contributions } = loan;
    const { own, gap } = mortgageCoverage(loan);

    function update(index, field, value) {
        onChange("contributions", contributions.map((existing, i) => (i === index ? { ...existing, [field]: value } : existing)));
    }

    return (
        <>
            <label className="flex flex-col gap-1">
                <span className="field-label">Your Contribution</span>
                <AffixInput
                    prefix="$"
                    value={loan.personalContribution}
                    onChange={(e) => onChange("personalContribution", onlyDecimal(e.target.value))}
                />
                <span className="field-hint">
                    {loan.personalContribution === "" && own !== null
                        ? `Left blank, it's what the others don't cover: ${formatCurrency(own)} a month.`
                        : "What you pay each month. This is what counts in your budget."}
                </span>
            </label>

            <div className="form-section">
                <span className="field-label">Other Contributions</span>

                {contributions.map((contribution, index) => (
                    <div key={contribution.id} className="flex items-end gap-2">
                        <label className="flex min-w-0 flex-1 flex-col gap-1">
                            <span className="field-label">Person or Source</span>
                            <input
                                type="text"
                                className={inputClasses}
                                placeholder="Partner, rent, ..."
                                value={contribution.name}
                                onChange={(e) => update(index, "name", e.target.value)}
                            />
                        </label>
                        <label className="flex w-32 shrink-0 flex-col gap-1">
                            <span className="field-label">Monthly</span>
                            <AffixInput
                                prefix="$"
                                value={contribution.amount}
                                onChange={(e) => update(index, "amount", onlyDecimal(e.target.value))}
                            />
                        </label>
                        <button
                            type="button"
                            onClick={() => onChange("contributions", contributions.filter((_, i) => i !== index))}
                            className="icon-btn mb-1.5 shrink-0"
                            aria-label="Remove contribution"
                        >
                            <XIcon size={14} />
                        </button>
                    </div>
                ))}

                {gap !== 0 && (
                    <span className="field-hint">
                        {gap > 0
                            ? `${formatCurrency(gap)} of the monthly mortgage isn't covered yet.`
                            : `This adds up to ${formatCurrency(-gap)} more than the monthly mortgage.`}
                    </span>
                )}

                <button
                    type="button"
                    onClick={() => onChange("contributions", [...contributions, { ...emptyContribution, id: crypto.randomUUID() }])}
                    className="btn btn-secondary self-start"
                >
                    <PlusIcon size={14} />
                    Add Contribution
                </button>
            </div>
        </>
    );
}

export default MortgageContributionFields;
