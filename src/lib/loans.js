// Which federal student loan rules apply to a loan, and how loans are grouped to be paid together. Used by the
// loan form and card, the Loans page, Home, Budgeting and the Taxes page.

import { itemName } from "@/lib/itemNames";
import { imageOf } from "@/lib/logos";

export const FEDERAL_STUDENT_AID = "Federal Student Aid";

// The subsidized/unsubsidized field only exists for federal student loans.
export function isFederalStudentLoan(loan) {
    return loan.type === "Student Loans" && loan.provider === FEDERAL_STUDENT_AID;
}

// On a subsidized federal loan the government pays the interest until repayment starts.
export function isSubsidized(loan) {
    return isFederalStudentLoan(loan) && loan.subsidy === "subsidized";
}

// A loan group is several loans paid off with one monthly payment, e.g. federal student loans billed together:
// { id, name, loans: [loan ids], monthlyPayment, paymentDay, notes }. A loan is in at most one group; if a
// hand-edited file lists it in two, the first one counts. Ids of deleted loans are ignored.
// Returns each group with its loans (in the loans' own order), and the loans in no group.
export function groupLoans(loans, groups) {
    const groupIdOf = new Map();
    for (const group of groups) {
        for (const id of group.loans || []) if (!groupIdOf.has(id)) groupIdOf.set(id, group.id);
    }
    return {
        grouped: groups.map((group) => ({ group, loans: loans.filter((loan) => groupIdOf.get(loan.id) === group.id) })),
        ungrouped: loans.filter((loan) => !groupIdOf.has(loan.id)),
    };
}

// The group each loan is in, by loan id.
export function groupsByLoan(loans, groups) {
    return new Map(groupLoans(loans, groups).grouped.flatMap(({ group, loans }) => loans.map((loan) => [loan.id, group])));
}

// The groups and the loans in no group as one list, in the order the Loans page shows them: { group, loans } or { loan }.
// A group sits where its first loan is, so the loans' own order places the groups too. Groups with no loans go last.
export function loanEntries(loans, groups) {
    const { grouped } = groupLoans(loans, groups);
    const entryOf = new Map(grouped.flatMap((entry) => entry.loans.map((loan) => [loan.id, entry])));
    const entries = new Set(loans.map((loan) => entryOf.get(loan.id) ?? { loan }));
    return [...entries, ...grouped.filter((entry) => entry.loans.length === 0)];
}

// What gets paid each month: one payment per group and one per loan in no group, in loanEntries() order, as
// { id, name, img, monthlyPayment, paymentDay }. A grouped loan's own monthly payment and payment day are
// ignored, since the group's payment covers it. A group with no loans left has nothing to pay.
export function loanPayments(loans, groups) {
    return loanEntries(loans, groups)
        .filter((entry) => entry.loan || entry.loans.length > 0)
        .map(({ group, loans: groupedLoans, loan }) => {
            const payer = group ?? loan;
            return {
                id: payer.id,
                name: itemName(group ? "loan-groups" : "loans", payer),
                img: group ? imageOf(groupedLoans) : loan.img,
                monthlyPayment: payer.monthlyPayment,
                paymentDay: payer.paymentDay,
            };
        });
}
