import { stateOptions } from "@/lib/taxInfo";

const beneficiaries = { key: "beneficiaries", label: "Beneficiaries" };
const employer = { key: "employer", label: "Employer" };

// What the investment account form, its card and its recurring investments look like for a type, unless the type
// below says otherwise. Also used while no type is picked.
// - `providerLabel` is what the company holding the account is called; it's always stored as `broker`,
// - `holding` is what a recurring investment buys (stored as `stock`), or null if there's nothing to name,
// - `recurring` is what one is called, or null if the type doesn't take them,
// - `weekends` is whether it also goes through on Saturdays and Sundays,
// - `fields` are the details the type asks for, in form order (see TypeFields.jsx).
const defaults = {
    providerLabel: "Broker",
    holding: { label: "Stock", placeholder: "e.g. VOO" },
    recurring: "Investment",
    weekends: false,
    fields: [],
};

const investmentTypes = {
    Brokerage: {
        fields: [{ key: "ownership", label: "Ownership", options: ["Individual", "Joint", "Custodial", "Trust"] }],
    },
    "Roth IRA": {
        holding: { label: "Stock or Fund", placeholder: "e.g. VTI" },
        fields: [beneficiaries],
    },
    "Traditional IRA": {
        holding: { label: "Stock or Fund", placeholder: "e.g. VTI" },
        fields: [beneficiaries],
    },
    "401K": {
        providerLabel: "Provider",
        holding: { label: "Fund", placeholder: "e.g. Target Date 2060" },
        recurring: "Contribution",
        fields: [
            employer,
            { key: "contributionType", label: "Contribution Type", options: ["Traditional (pre-tax)", "Roth (after-tax)", "Both"] },
            beneficiaries,
        ],
    },
    HSA: {
        providerLabel: "Provider",
        holding: { label: "Fund", placeholder: "Blank if kept as cash" },
        recurring: "Contribution",
        fields: [
            { key: "hsaCoverage", label: "Health Plan Coverage", options: ["Self-only", "Family"] },
            beneficiaries,
        ],
    },
    "529 Plan": {
        providerLabel: "Provider",
        holding: { label: "Portfolio", placeholder: "e.g. Target Enrollment 2040" },
        recurring: "Contribution",
        fields: [
            { key: "student", label: "Student (Beneficiary)" },
            { key: "planState", label: "Plan's State", options: stateOptions.map((state) => state.label) },
        ],
    },
    Pension: {
        providerLabel: "Provider",
        holding: null,
        recurring: "Contribution",
        fields: [
            employer,
            { key: "monthlyBenefit", label: "Expected Monthly Benefit", money: true, cents: true },
            { key: "benefitStartYear", label: "Benefits Start (Year)", digits: true },
            { key: "vestedDate", label: "Fully Vested On", date: true },
            beneficiaries,
        ],
    },
    CD: {
        providerLabel: "Bank",
        holding: null,
        recurring: null,
        fields: [
            { key: "depositAmount", label: "Amount Deposited", money: true, cents: true },
            { key: "apy", label: "APY", percent: true },
            { key: "openDate", label: "Opened On", date: true },
            { key: "maturityDate", label: "Matures On", date: true },
            { key: "atMaturity", label: "At Maturity", options: ["Renews automatically", "Pays out"] },
        ],
    },
    Crypto: {
        providerLabel: "Exchange",
        holding: { label: "Coin", placeholder: "e.g. BTC" },
        weekends: true,
        fields: [
            { key: "heldIn", label: "Held In", options: ["Exchange", "Software Wallet", "Hardware Wallet"] },
            { key: "walletAddress", label: "Wallet Address", copyable: true },
        ],
    },
};

export const investmentTypeNames = Object.keys(investmentTypes);

export function investmentTypeInfo(type) {
    return { ...defaults, ...investmentTypes[type] };
}

// Every type's field keys, so switching types keeps what was typed for the others.
export const allInvestmentFieldKeys = [
    ...new Set(Object.values(investmentTypes).flatMap((info) => (info.fields ?? []).map((field) => field.key))),
];
