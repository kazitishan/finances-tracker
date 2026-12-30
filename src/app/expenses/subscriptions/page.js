"use client";

import { Suspense, useEffect, useState } from "react";
import AddSubscriptionModal from "@/components/modals/AddSubscriptionModal";
import SubscriptionInfo from "@/components/info/SubscriptionInfo";
import RearrangeModal from "@/components/modals/RearrangeModal";
import PageHeader from "@/components/ui/PageHeader";
import EmptyState from "@/components/ui/EmptyState";
import { NoMatches } from "@/components/ui/SearchInput";
import { useToast } from "@/components/ToastProvider";
import { useUrlFilters } from "@/components/useUrlFilters";
import { findPaymentAccount } from "@/util/findPaymentAccount";
import { formatCurrency, matchesSearch } from "@/lib/formUtils";
import { imageOf } from "@/lib/logos";
import { itemName } from "@/lib/itemNames";
import { typeLabel } from "@/components/dropdowns/TypeDropdown";

function Subscriptions() {
  const showToast = useToast();
  const [subscriptions, setSubscriptions] = useState([]);
  const [search, setSearch] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [creditCards, setCreditCards] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingSubscription, setEditingSubscription] = useState(null);
  const [isRearrangeOpen, setIsRearrangeOpen] = useState(false);
  const [addModalKey, setAddModalKey] = useState(0);
  const [rearrangeModalKey, setRearrangeModalKey] = useState(0);

  useEffect(() => {
    fetch("/api/subscriptions")
      .then((res) => res.json())
      .then((data) => {
        setSubscriptions(data);
        setLoaded(true);
      });
    fetch("/api/credit-cards")
      .then((res) => res.json())
      .then(setCreditCards);
    fetch("/api/bank-accounts")
      .then((res) => res.json())
      .then(setBankAccounts);
  }, []);

  function handleSaved(item) {
    setSubscriptions((prev) => {
      const exists = prev.some((subscription) => subscription.id === item.id);
      return exists
        ? prev.map((subscription) => (subscription.id === item.id ? item : subscription))
        : [...prev, item];
    });
  }

  function handleAddClick() {
    setEditingSubscription(null);
    setAddModalKey((key) => key + 1);
    setIsAddOpen(true);
  }

  function handleEdit(subscription) {
    setEditingSubscription(subscription);
    setAddModalKey((key) => key + 1);
    setIsAddOpen(true);
  }

  async function handleTogglePaused(subscription) {
    const paused = !subscription.paused;
    try {
      const res = await fetch(`/api/subscriptions/${subscription.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...subscription, paused }),
      });
      if (!res.ok) throw new Error(`Save failed: ${res.status}`);
      handleSaved(await res.json());
      showToast(paused ? "Paused" : "Resumed");
    } catch {
      showToast(paused ? "Couldn't pause" : "Couldn't resume");
    }
  }

  async function handleDelete(id) {
    const res = await fetch(`/api/subscriptions/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error(`Delete failed: ${res.status}`);
    setSubscriptions((prev) => prev.filter((subscription) => subscription.id !== id));
  }

  async function handleReorder(orderedIds) {
    const res = await fetch("/api/subscriptions", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: orderedIds }),
    });
    setSubscriptions(await res.json());
  }

  // Paused subscriptions cost nothing, and aren't in the total count, until they're resumed.
  const activeSubscriptions = subscriptions.filter((subscription) => !subscription.paused);

  const monthlyTotal = activeSubscriptions
    .filter((subscription) => subscription.billingCycle !== "year" && subscription.cost)
    .reduce((sum, subscription) => sum + Number(subscription.cost), 0);

  const yearlyPayments = activeSubscriptions
    .filter((subscription) => subscription.billingCycle === "year" && subscription.cost)
    .reduce((sum, subscription) => sum + Number(subscription.cost), 0);
  const yearlyTotal = monthlyTotal * 12 + yearlyPayments;

  const filters = useUrlFilters(subscriptions, [
    {
      key: "status",
      label: "Status",
      getValue: (subscription) => (subscription.paused ? "Paused" : "Active"),
    },
    {
      key: "subscription",
      label: "Subscription",
      getValue: (subscription) => subscription.subscription,
      getImage: (name, items) => imageOf(items),
    },
    {
      key: "type",
      label: "Type",
      getValue: (subscription) => typeLabel(subscription.type, subscription.otherType),
    },
    {
      key: "paymentMethod",
      label: "Payment Method",
      getValue: (subscription) =>
        findPaymentAccount(subscription.paymentMethod, { creditCards, bankAccounts })?.displayName,
    },
  ]);

  const filteredSubscriptions = subscriptions.filter((subscription) =>
    filters.matches(subscription) && matchesSearch([subscription.name, subscription.subscription, typeLabel(subscription.type, subscription.otherType)], search)
  );

  // Paused matches stay out of the count, unless they're all a filter or search finds (like Status: Paused).
  const activeShown = filteredSubscriptions.filter((subscription) => !subscription.paused).length;
  const isNarrowed = filters.activeCount > 0 || search.trim() !== "";
  const shownCount = isNarrowed && activeShown === 0 ? filteredSubscriptions.length : activeShown;

  return (
    <div>
      <PageHeader
        title="Subscriptions"
        count={loaded ? activeSubscriptions.length : null}
        shownCount={shownCount}
        searchable={subscriptions.length > 0}
        search={search}
        onSearchChange={setSearch}
        filters={filters}
        stats={[
          {
            label: "Monthly Total",
            value: monthlyTotal > 0 ? formatCurrency(monthlyTotal) : null,
          },
          {
            label: "Yearly Total",
            value: yearlyTotal > 0 ? formatCurrency(yearlyTotal) : null,
          },
        ]}
        onRearrange={() => {
          setRearrangeModalKey((key) => key + 1);
          setIsRearrangeOpen(true);
        }}
        onAdd={handleAddClick}
      />

      {/* All subscriptions */}
      {loaded && subscriptions.length === 0 && <EmptyState noun="subscriptions" onAdd={handleAddClick} />}
      {subscriptions.length > 0 && filteredSubscriptions.length === 0 && <NoMatches query={search} />}

      <div className="flex flex-col gap-3">
        {filteredSubscriptions.map((subscription) => (
          <SubscriptionInfo
            key={subscription.id}
            subscription={subscription}
            creditCards={creditCards}
            bankAccounts={bankAccounts}
            onTogglePaused={() => handleTogglePaused(subscription)}
            onEdit={() => handleEdit(subscription)}
          />
        ))}
      </div>

      <AddSubscriptionModal
        key={`add-${addModalKey}`}
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        itemId={editingSubscription?.id}
        initialData={editingSubscription}
        onSaved={handleSaved}
        onDelete={handleDelete}
      />

      <RearrangeModal
        key={`rearrange-${rearrangeModalKey}`}
        isOpen={isRearrangeOpen}
        onClose={() => setIsRearrangeOpen(false)}
        items={subscriptions}
        getLabel={(subscription) => itemName("subscriptions", subscription)}
        onReorder={handleReorder}
        onDelete={handleDelete}
      />
    </div>
  );
}

export default function SubscriptionsPage() {
  // useUrlFilters reads the URL's search params, which needs a Suspense boundary.
  return (
    <Suspense>
      <Subscriptions />
    </Suspense>
  );
}
