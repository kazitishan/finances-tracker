"use client";

import AffixInput from "@/components/ui/AffixInput";
import DetailRow from "@/components/ui/DetailRow";
import { formatCurrency, inputClasses, onlyDecimal, onlyDigits } from "@/lib/formUtils";
import { parseDateString } from "@/lib/recurringInvestments";

// The details that depend on an item's type (insurance and investment accounts), from a list of fields:
// { key, label } for plain text, plus one of
// - `money`: a dollar amount, shown in whole dollars unless `cents` is set,
// - `percent`: a rate,
// - `date`: a "YYYY-MM-DD" date,
// - `options`: picked from a list,
// - `digits`: a four-digit number such as a year.
// `copyable` fields copy on click on the card.

function TypeField({ field, value, onChange }) {
    if (field.money || field.percent) {
        return (
            <AffixInput
                prefix={field.money ? "$" : undefined}
                suffix={field.percent ? "%" : undefined}
                value={value}
                onChange={(e) => onChange(onlyDecimal(e.target.value))}
            />
        );
    }
    if (field.options) {
        return (
            <select className={inputClasses} value={value} onChange={(e) => onChange(e.target.value)}>
                <option value="">--</option>
                {field.options.map((option) => (
                    <option key={option} value={option}>
                        {option}
                    </option>
                ))}
            </select>
        );
    }
    if (field.digits) {
        return (
            <input
                type="text"
                maxLength={4}
                className={inputClasses}
                value={value}
                onChange={(e) => onChange(onlyDigits(e.target.value))}
            />
        );
    }
    return <input type={field.date ? "date" : "text"} className={inputClasses} value={value} onChange={(e) => onChange(e.target.value)} />;
}

// The form's inputs. `onChange` gets the field's key and its new value.
export function TypeFieldInputs({ fields, values, onChange }) {
    return fields.map((field) => (
        <label key={field.key} className="flex flex-col gap-1">
            <span className="field-label">{field.label}</span>
            <TypeField field={field} value={values[field.key]} onChange={(value) => onChange(field.key, value)} />
        </label>
    ));
}

function displayValue(field, value) {
    if (!value) return value;
    if (field.money) return formatCurrency(value, { cents: Boolean(field.cents) });
    if (field.percent) return `${value}%`;
    if (field.date) return parseDateString(value)?.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    return value;
}

// The card's rows. Empty fields are left out.
export function TypeFieldRows({ fields, values }) {
    return fields.map((field) => (
        <DetailRow key={field.key} label={field.label} value={displayValue(field, values[field.key])} copyable={field.copyable} />
    ));
}
