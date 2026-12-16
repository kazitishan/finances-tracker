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

// What gets paid each month: one payment per group, then one per loan in no group, as
// { id, name, img, monthlyPayment, paymentDay }. A grouped loan's own monthly payment and payment day are
// ignored, since the group's payment covers it. A group with no loans left has nothing to pay.
export function loanPayments(loans, groups) {
    const { grouped, ungrouped } = groupLoans(loans, groups);
    return [
        ...grouped.filter(({ loans }) => loans.length > 0).map(({ group, loans }) => ({
            id: group.id,
            name: itemName("loan-groups", group),
            img: imageOf(loans),
            monthlyPayment: group.monthlyPayment,
            paymentDay: group.paymentDay,
        })),
        ...ungrouped.map((loan) => ({
            id: loan.id,
            name: itemName("loans", loan),
            img: loan.img,
            monthlyPayment: loan.monthlyPayment,
            paymentDay: loan.paymentDay,
        })),
    ];
}
