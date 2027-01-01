"use client";

import { useEffect, useState } from "react";
import LogoDropdown from "@/components/dropdowns/LogoDropdown";
import TypeDropdown from "@/components/dropdowns/TypeDropdown";
import platforms from "@/data/platforms.json";
import { maskLast4 } from "@/lib/formUtils";
import { getBankAccounts } from "@/util/getBankAccounts";
import { getPaymentMethods } from "@/util/getPaymentMethods";
import { investmentTypeNames } from "@/lib/investmentTypes";
import { itemName } from "@/lib/itemNames";

export const banks = platforms.bank;
export const brokers = platforms.broker;
export const subscriptions = platforms.subscription;
export const loanProviders = [...banks, ...platforms["loan-provider"]].sort((a, b) => a.name.localeCompare(b.name));
export const cdProviders = [...banks, ...brokers].sort((a, b) => a.name.localeCompare(b.name));
export const healthInsuranceProviders = platforms.healthInsurance;
export const insuranceProviders = platforms.insurance;
export const allInsuranceProviders = [...healthInsuranceProviders, ...insuranceProviders];

// Health plans come from health insurers; every other type of insurance from the rest.
export function insuranceProvidersFor(insuranceType) {
    return insuranceType === "Health" ? healthInsuranceProviders : insuranceProviders;
}

// CDs come from banks as well as brokers; every other investment account from a broker.
export function investmentProviderType(investmentType) {
    return investmentType === "CD" ? "cd-provider" : "broker";
}

const typesByType = {
    "insurance-type": ["Health", "Auto", "Life", "Home", "Other"],
    "investment-type": investmentTypeNames,
    "loan-type": ["Mortgage", "Student Loans", "Personal Loans", "Business Loans", "Auto Loan", "Other"],
    "utility-type": ["Water", "Energy", "Gas", "Internet", "Phone", "Cable TV", "Trash", "Other"],
    "subscription-type": [
        "AI", "Cloud Storage", "Dating", "Education", "Entertainment", "Food Delivery", "Gaming", "Gym",
        "Health", "Music", "News", "Productivity", "Security", "Shopping", "Software", "Streaming", "Tech", "Other",
    ],
    "income-type": ["Full-time Job", "Part-time Job", "Contract", "Freelancing", "Gig Work", "Other"],
    "payment-type": ["Direct Deposit", "Check", "Cash", "Other"],
    "expense-category": [
        "Self-care", "Health", "Supplements", "Home-care", "Food",
        "Clothing", "Electronics", "Entertainment", "Gifts", "Hobbies", "Pets", "Travel", "Other",
    ],
};

// Type lists with a search box.
const searchableTypes = ["subscription-type", "loan-type", "insurance-type", "utility-type", "expense-category"];

const optionsByType = {
    bank: banks,
    broker: brokers,
    "cd-provider": cdProviders,
    "loan-provider": loanProviders,
    subscription: subscriptions,
    "health-insurance-provider": healthInsuranceProviders,
    "insurance-provider": insuranceProviders,
};

function placeholders(type, label = type.replaceAll("-", " ")) {
    // "u" is left out for "a utility type".
    const article = /^[aeio]/.test(label) ? "an" : "a";
    const plural = label.endsWith("y") ? `${label.slice(0, -1)}ies` : `${label}s`;
    return {
        placeholder: `Select ${article} ${label}`,
        searchPlaceholder: `Search ${plural}...`,
        namePlaceholder: `Enter ${label} name`,
        emptyText: `No ${plural} found`,
    };
}

// Dropdown Types:
// Dropdown of all of the default platforms + "Other":
// "bank"
// "broker"
// "cd-provider": the banks and brokers.
// "subscription"
// "loan-provider"
// "health-insurance-provider"
// "insurance-provider"
// "bank-account": Dropdown of the user's bank accounts.
// "payment-method": Dropdown of the user's credit and debit cards.
// "insurance-type": Dropdown of the insurance types (Health, Auto, Life, Home, Other).
// "investment-type": Dropdown of the investment account types (Brokerage, Roth IRA, Traditional IRA, 401K, HSA, 529 Plan, Pension, CD, Crypto).
// "loan-type": Dropdown of the loan types (Mortgage, Student Loans, Personal Loans, Business Loans, Auto Loan, Other).
// "utility-type": Dropdown of the utility types (Water, Energy, Gas, Internet, Phone, Cable TV, Trash, Other).
// "subscription-type": Dropdown of what a subscription is for (AI, Cloud Storage, Music, ..., Other).
// "income-type": Dropdown of the income types (Full-time Job, Part-time Job, Contract, Freelancing, Gig Work, Other).
// "payment-type": Dropdown of how income is paid (Direct Deposit, Check, Cash, Other).
// "expense-category": Dropdown of what an other expense is for (Self-care, Health, Food, ..., Other).
//     Picking "Other" on any of these asks for the type; that's `otherValue`.
// `label` replaces the type in the placeholders of a platform dropdown, e.g. "exchange" for "Select an exchange".
function Dropdown({ type, value, onChange, customLogo, onCustomLogoChange, otherValue, onOtherChange, label }) {
    const [bankAccounts, setBankAccounts] = useState([]);
    const [paymentMethods, setPaymentMethods] = useState([]);

    useEffect(() => {
        if (type === "bank-account") getBankAccounts().then(setBankAccounts);
        if (type === "payment-method") getPaymentMethods().then(setPaymentMethods);
    }, [type]);

    if (typesByType[type]) {
        return (
            <TypeDropdown
                types={typesByType[type]}
                value={value}
                otherValue={otherValue}
                onChange={onChange}
                onOtherChange={onOtherChange}
                placeholder={placeholders(type).placeholder}
                otherPlaceholder={`Enter ${type.replaceAll("-", " ")}`}
                searchable={searchableTypes.includes(type)}
                searchPlaceholder={placeholders(type).searchPlaceholder}
            />
        );
    }

    // The user's credit cards and the debit cards on their bank accounts, picked by `credit:<id>` / `debit:<id>`.
    if (type === "payment-method") {
        const options = paymentMethods.map((method) => ({
            value: method.value,
            name: method.name,
            detail: maskLast4(method.last4),
            image: method.img,
            keywords: method.bank,
        }));

        return (
            <LogoDropdown
                options={options}
                value={value}
                onChange={onChange}
                allowOther={false}
                {...placeholders(type)}
            />
        );
    }

    // The user's own bank accounts, picked by id. They're added on the Bank Accounts page, so there's no "Other".
    if (type === "bank-account") {
        const options = bankAccounts.map((account) => ({
            value: account.id,
            name: itemName("bank-accounts", account),
            detail: account.accountNumber ? maskLast4(account.accountNumber) : null,
            image: account.img,
            keywords: account.bank,
        }));

        return (
            <LogoDropdown
                options={options}
                value={value}
                onChange={onChange}
                allowOther={false}
                {...placeholders(type)}
            />
        );
    }

    const options = optionsByType[type];
    if (!options) throw new Error(`Unknown dropdown type: ${type}`);

    return (
        <LogoDropdown
            options={options}
            value={value}
            onChange={onChange}
            customLogo={customLogo}
            onCustomLogoChange={onCustomLogoChange}
            {...placeholders(type, label)}
        />
    );
}

export default Dropdown;
