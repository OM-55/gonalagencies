"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Info,
  Loader2,
  MapPin,
  Plus,
  Power,
  Save,
  Store,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import type { PublicDeliveryConfig } from "@/lib/delivery/server";
import type {
  DeliveryZoneRecord,
  DeliveryZoneType,
} from "@/lib/delivery/types";
import {
  bulkAddPincodesAction,
  deleteDeliveryZoneAction,
  deletePincodeAction,
  saveDeliverySettingsAction,
  toggleDeliveryZoneAction,
  upsertDeliveryZoneAction,
} from "@/app/(admin)/admin/delivery/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn, formatINR } from "@/lib/utils";

interface ZoneDraft {
  id?: string;
  name: string;
  zoneType: DeliveryZoneType;
  deliveryFee: string;
  freeDeliveryThreshold: string;
  etaLabel: string;
  codAllowed: boolean;
  isActive: boolean;
  sortOrder: string;
  notes: string;
}

const EMPTY_ZONE_DRAFT: ZoneDraft = {
  name: "",
  zoneType: "local",
  deliveryFee: "0",
  freeDeliveryThreshold: "",
  etaLabel: "1–2 days",
  codAllowed: true,
  isActive: true,
  sortOrder: "0",
  notes: "",
};

export function DeliveryManagerClient({
  initialConfig,
  canEdit,
}: {
  initialConfig: PublicDeliveryConfig;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<"areas" | "settings">(
    "areas"
  );
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Delivery Zone create/edit form state
  const [zoneFormOpen, setZoneFormOpen] = React.useState(false);
  const [zoneDraft, setZoneDraft] = React.useState<ZoneDraft>(EMPTY_ZONE_DRAFT);
  const [savingZone, setSavingZone] = React.useState(false);

  // Per-zone PIN add inputs
  const [pinInputs, setPinInputs] = React.useState<
    Record<string, { pincodes: string; areaLabel: string }>
  >({});
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Settings form state
  const [settings, setSettings] = React.useState(initialConfig.settings);
  const [savingSettings, setSavingSettings] = React.useState(false);

  const zones = initialConfig.zones;
  const totalPins = zones.reduce((sum, z) => sum + z.pincodes.length, 0);

  const openNewZone = () => {
    setZoneDraft({
      ...EMPTY_ZONE_DRAFT,
      sortOrder: String(zones.length + 1),
    });
    setZoneFormOpen(true);
    setFeedback(null);
  };

  const openEditZone = (zone: DeliveryZoneRecord) => {
    setZoneDraft({
      id: zone.id,
      name: zone.name,
      zoneType: zone.zoneType,
      deliveryFee: String(zone.deliveryFee),
      freeDeliveryThreshold:
        zone.freeDeliveryThreshold !== null
          ? String(zone.freeDeliveryThreshold)
          : "",
      etaLabel: zone.etaLabel,
      codAllowed: zone.codAllowed,
      isActive: zone.isActive,
      sortOrder: String(zone.sortOrder),
      notes: zone.notes ?? "",
    });
    setZoneFormOpen(true);
    setFeedback(null);
  };

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || savingZone) return;
    setSavingZone(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      if (zoneDraft.id) fd.append("id", zoneDraft.id);
      fd.append("name", zoneDraft.name);
      fd.append("zoneType", zoneDraft.zoneType);
      fd.append("deliveryFee", zoneDraft.deliveryFee);
      fd.append("freeDeliveryThreshold", zoneDraft.freeDeliveryThreshold);
      fd.append("etaLabel", zoneDraft.etaLabel);
      fd.append("codAllowed", String(zoneDraft.codAllowed));
      fd.append("isActive", String(zoneDraft.isActive));
      fd.append("sortOrder", zoneDraft.sortOrder);
      fd.append("notes", zoneDraft.notes);

      const res = await upsertDeliveryZoneAction(fd);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setZoneFormOpen(false);
        setZoneDraft(EMPTY_ZONE_DRAFT);
        router.refresh();
      }
    } finally {
      setSavingZone(false);
    }
  };

  const handleToggleZone = async (zone: DeliveryZoneRecord) => {
    if (!canEdit) return;
    setBusyId(zone.id);
    setFeedback(null);
    try {
      const res = await toggleDeliveryZoneAction(zone.id, !zone.isActive);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteZone = async (zone: DeliveryZoneRecord) => {
    if (!canEdit) return;
    if (
      !window.confirm(
        `Delete delivery area "${zone.name}" and its ${zone.pincodes.length} PIN code(s)? Existing orders will NOT be affected.`
      )
    ) {
      return;
    }
    setBusyId(zone.id);
    setFeedback(null);
    try {
      const res = await deleteDeliveryZoneAction(zone.id);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleAddPins = async (zoneId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const entry = pinInputs[zoneId];
    if (!entry?.pincodes?.trim()) return;

    setBusyId(`pin-${zoneId}`);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("zoneId", zoneId);
      fd.append("pincodes", entry.pincodes);
      fd.append("areaLabel", entry.areaLabel ?? "");

      const res = await bulkAddPincodesAction(fd);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        setPinInputs((prev) => ({
          ...prev,
          [zoneId]: { pincodes: "", areaLabel: "" },
        }));
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePin = async (pinId: string) => {
    if (!canEdit) return;
    setBusyId(`delpin-${pinId}`);
    setFeedback(null);
    try {
      const res = await deletePincodeAction(pinId);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || savingSettings) return;
    setSavingSettings(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("storePickupEnabled", String(settings.storePickupEnabled));
      fd.append("storePickupLabel", settings.storePickupLabel);
      fd.append("storePickupAddress", settings.storePickupAddress);
      fd.append("storePickupInstructions", settings.storePickupInstructions);
      fd.append("unlistedPincodePolicy", settings.unlistedPincodePolicy);
      fd.append("unlistedPincodeMessage", settings.unlistedPincodeMessage);

      const res = await saveDeliverySettingsAction(fd);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) router.refresh();
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-primary">
            Sakoli Showroom Logistics
          </p>
          <h1 className="font-display text-2xl font-bold text-ink-primary">
            Delivery Areas, Porter Rates &amp; Pickup
          </h1>
          <p className="text-sm text-ink-secondary">
            Configure serviceable areas (e.g. Sakoli, Bhandara, Nagpur), PIN
            codes, area Porter charges, and Free Showroom Pickup.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="subtle">
            {zones.length} Area{zones.length === 1 ? "" : "s"} · {totalPins} PIN
            {totalPins === 1 ? "" : "s"}
          </Badge>
          {canEdit && activeTab === "areas" && (
            <Button size="sm" variant="accent" onClick={openNewZone}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Delivery Area</span>
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("areas")}
          className={cn(
            "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-colors",
            activeTab === "areas"
              ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
              : "border-line bg-surface text-ink-primary hover:border-brand-primary"
          )}
        >
          <Truck className="h-4 w-4" aria-hidden="true" />
          <span>Delivery Areas &amp; PIN Codes ({zones.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("settings")}
          className={cn(
            "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-colors",
            activeTab === "settings"
              ? "border-brand-primary bg-brand-primary text-brand-primary-fg"
              : "border-line bg-surface text-ink-primary hover:border-brand-primary"
          )}
        >
          <Store className="h-4 w-4" aria-hidden="true" />
          <span>Showroom Pickup &amp; Unlisted PINs</span>
        </button>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={cn(
            "flex items-center gap-2.5 rounded-token-md border px-4 py-3 text-sm font-medium",
            feedback.type === "success"
              ? "border-status-success/30 bg-status-success-bg text-status-success"
              : "border-status-danger/30 bg-status-danger-bg text-status-danger"
          )}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Porter Pricing Precedence Reference */}
      <Card className="border-brand-primary/25 bg-brand-primary/[0.03]">
        <CardContent className="flex items-start gap-3 p-4 text-xs text-ink-secondary sm:text-sm">
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-bold text-ink-primary">
              Delivery Pricing Precedence (Zero Double-Charging)
            </p>
            <p className="leading-relaxed">
              <strong>1. Free Showroom Pickup (Sakoli)</strong> = ₹0 always.{" "}
              <strong>2. Custom Order Charge</strong> (set per order in Admin →
              Orders for custom Porter quotes) replaces the order delivery fee.{" "}
              <strong>3. Product-Specific Charge</strong> (optional field on a
              product) replaces the Area rate — never added on top.{" "}
              <strong>4. Area-Based Charge</strong> applies to all standard
              items in that PIN&apos;s delivery area.
            </p>
          </div>
        </CardContent>
      </Card>

      {activeTab === "areas" && (
        <div className="space-y-5">
          {/* Create / Edit Delivery Area Form */}
          {canEdit && zoneFormOpen && (
            <Card className="border-brand-primary/40">
              <CardHeader className="flex flex-row items-center justify-between border-b border-line pb-3.5">
                <CardTitle className="text-base">
                  {zoneDraft.id
                    ? `Edit Delivery Area: ${zoneDraft.name}`
                    : "Create Delivery Area"}
                </CardTitle>
                <button
                  type="button"
                  onClick={() => setZoneFormOpen(false)}
                  aria-label="Close delivery area form"
                  className="text-ink-secondary hover:text-ink-primary"
                >
                  <X className="h-4 w-4" />
                </button>
              </CardHeader>
              <CardContent className="pt-4">
                <form onSubmit={handleSaveZone} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="dz-name"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        Area / Destination Name *
                      </label>
                      <Input
                        id="dz-name"
                        required
                        value={zoneDraft.name}
                        onChange={(e) =>
                          setZoneDraft((d) => ({ ...d, name: e.target.value }))
                        }
                        placeholder="e.g. Sakoli, Bhandara, Nagpur"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="dz-type"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        Area Category *
                      </label>
                      <select
                        id="dz-type"
                        value={zoneDraft.zoneType}
                        onChange={(e) =>
                          setZoneDraft((d) => ({
                            ...d,
                            zoneType: e.target.value as DeliveryZoneType,
                          }))
                        }
                        className="min-h-[44px] w-full rounded-token-md border border-line bg-surface px-3 text-sm text-ink-primary"
                      >
                        <option value="local">
                          Local (Sakoli &amp; nearby)
                        </option>
                        <option value="regional">
                          Regional / Outstation (e.g. Bhandara, Nagpur)
                        </option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="dz-fee"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        Standard Porter Charge (₹) *
                      </label>
                      <Input
                        id="dz-fee"
                        type="number"
                        min={0}
                        step={1}
                        required
                        value={zoneDraft.deliveryFee}
                        onChange={(e) =>
                          setZoneDraft((d) => ({
                            ...d,
                            deliveryFee: e.target.value,
                          }))
                        }
                        placeholder="Enter ₹ amount (0 for free)"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="dz-free"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        Free Delivery Above (₹, optional)
                      </label>
                      <Input
                        id="dz-free"
                        type="number"
                        min={0}
                        step={1}
                        value={zoneDraft.freeDeliveryThreshold}
                        onChange={(e) =>
                          setZoneDraft((d) => ({
                            ...d,
                            freeDeliveryThreshold: e.target.value,
                          }))
                        }
                        placeholder="Leave blank if always charged"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="dz-eta"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        Estimated Delivery Time *
                      </label>
                      <Input
                        id="dz-eta"
                        required
                        value={zoneDraft.etaLabel}
                        onChange={(e) =>
                          setZoneDraft((d) => ({
                            ...d,
                            etaLabel: e.target.value,
                          }))
                        }
                        placeholder="e.g. Same day / 1–2 days"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="dz-order"
                        className="block text-xs font-semibold text-ink-primary"
                      >
                        Display Order
                      </label>
                      <Input
                        id="dz-order"
                        type="number"
                        min={0}
                        value={zoneDraft.sortOrder}
                        onChange={(e) =>
                          setZoneDraft((d) => ({
                            ...d,
                            sortOrder: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="dz-notes"
                      className="block text-xs font-semibold text-ink-primary"
                    >
                      Internal Porter / Dispatch Notes (optional)
                    </label>
                    <Input
                      id="dz-notes"
                      value={zoneDraft.notes}
                      onChange={(e) =>
                        setZoneDraft((d) => ({ ...d, notes: e.target.value }))
                      }
                      placeholder="e.g. Standard Porter Mini Truck / Tata Ace quotation"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-5 pt-1">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink-primary">
                      <input
                        type="checkbox"
                        checked={zoneDraft.codAllowed}
                        onChange={(e) =>
                          setZoneDraft((d) => ({
                            ...d,
                            codAllowed: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 accent-brand-primary"
                      />
                      <span>Allow Cash on Delivery (COD)</span>
                    </label>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink-primary">
                      <input
                        type="checkbox"
                        checked={zoneDraft.isActive}
                        onChange={(e) =>
                          setZoneDraft((d) => ({
                            ...d,
                            isActive: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 accent-brand-primary"
                      />
                      <span>Area Active for Online Checkout</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
                    <Button type="submit" variant="accent" disabled={savingZone}>
                      {savingZone ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      <span>
                        {zoneDraft.id ? "Save Area Changes" : "Create Area"}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setZoneFormOpen(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Delivery Area Cards */}
          {zones.length === 0 ? (
            <Card className="p-8 text-center">
              <div className="mx-auto max-w-md space-y-3">
                <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-subtle text-brand-primary">
                  <MapPin className="h-6 w-6" />
                </span>
                <h2 className="font-display text-lg font-bold text-ink-primary">
                  No delivery areas configured yet
                </h2>
                <p className="text-sm text-ink-secondary">
                  Add your first delivery area (such as Sakoli, Bhandara, or
                  Nagpur) with its standard Porter delivery charge and 6-digit
                  PIN codes. Until then, customers will be prompted to confirm
                  delivery with the showroom or use Free Showroom Pickup.
                </p>
                {canEdit && (
                  <Button variant="accent" onClick={openNewZone}>
                    <Plus className="h-4 w-4" />
                    <span>Add First Delivery Area</span>
                  </Button>
                )}
              </div>
            </Card>
          ) : (
            <div className="space-y-4">
              {zones.map((zone) => {
                const pinEntry = pinInputs[zone.id] ?? {
                  pincodes: "",
                  areaLabel: "",
                };
                return (
                  <Card
                    key={zone.id}
                    className={cn(!zone.isActive && "opacity-70")}
                  >
                    <CardHeader className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="text-lg">{zone.name}</CardTitle>
                          <Badge
                            variant={
                              zone.zoneType === "local" ? "primary" : "info"
                            }
                          >
                            {zone.zoneType === "local"
                              ? "Local Area"
                              : "Regional / Outstation"}
                          </Badge>
                          <Badge
                            variant={zone.isActive ? "success" : "subtle"}
                          >
                            {zone.isActive ? "Active" : "Disabled"}
                          </Badge>
                          {!zone.codAllowed && (
                            <Badge variant="warning">COD Off</Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary sm:text-sm">
                          <span>
                            Porter Charge:{" "}
                            <strong className="price-numeric text-ink-primary">
                              {zone.deliveryFee === 0
                                ? "FREE (₹0)"
                                : formatINR(zone.deliveryFee)}
                            </strong>
                          </span>
                          {zone.freeDeliveryThreshold !== null && (
                            <span>
                              Free above:{" "}
                              <strong className="price-numeric text-status-success">
                                {formatINR(zone.freeDeliveryThreshold)}
                              </strong>
                            </span>
                          )}
                          <span>
                            ETA:{" "}
                            <strong className="text-ink-primary">
                              {zone.etaLabel}
                            </strong>
                          </span>
                        </div>
                        {zone.notes && (
                          <p className="text-xs text-ink-secondary">
                            Note: {zone.notes}
                          </p>
                        )}
                      </div>

                      {canEdit && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEditZone(zone)}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === zone.id}
                            onClick={() => handleToggleZone(zone)}
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{zone.isActive ? "Disable" : "Enable"}</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busyId === zone.id}
                            onClick={() => handleDeleteZone(zone)}
                            className="text-status-danger hover:bg-status-danger-bg"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </CardHeader>

                    <CardContent className="space-y-4 pt-4">
                      {/* Existing PIN Chips */}
                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                          Configured PIN Codes ({zone.pincodes.length})
                        </p>
                        {zone.pincodes.length === 0 ? (
                          <p className="rounded-token-md border border-dashed border-line bg-canvas/50 px-3 py-2 text-xs text-ink-secondary">
                            No PIN codes added to {zone.name} yet. Add one or
                            more 6-digit PINs below so customers can match this
                            area at checkout.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {zone.pincodes.map((pin) => (
                              <span
                                key={pin.id}
                                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-3 py-1 text-xs font-semibold text-ink-primary"
                              >
                                <span className="font-mono">{pin.pincode}</span>
                                {pin.areaLabel && (
                                  <span className="text-ink-secondary">
                                    · {pin.areaLabel}
                                  </span>
                                )}
                                {canEdit && (
                                  <button
                                    type="button"
                                    aria-label={`Remove PIN ${pin.pincode}`}
                                    disabled={busyId === `delpin-${pin.id}`}
                                    onClick={() => handleDeletePin(pin.id)}
                                    className="ml-0.5 text-ink-secondary hover:text-status-danger"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Bulk Add PIN Form */}
                      {canEdit && (
                        <form
                          onSubmit={(e) => handleAddPins(zone.id, e)}
                          className="grid gap-2 border-t border-dashed border-line pt-3.5 sm:grid-cols-12"
                        >
                          <div className="sm:col-span-6">
                            <Input
                              value={pinEntry.pincodes}
                              onChange={(e) =>
                                setPinInputs((prev) => ({
                                  ...prev,
                                  [zone.id]: {
                                    ...pinEntry,
                                    pincodes: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Add 6-digit PINs (comma or space separated)"
                              aria-label={`Add PIN codes for ${zone.name}`}
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <Input
                              value={pinEntry.areaLabel}
                              onChange={(e) =>
                                setPinInputs((prev) => ({
                                  ...prev,
                                  [zone.id]: {
                                    ...pinEntry,
                                    areaLabel: e.target.value,
                                  },
                                }))
                              }
                              placeholder="Locality label (optional)"
                              aria-label={`Locality label for ${zone.name}`}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <Button
                              type="submit"
                              variant="primary"
                              className="w-full"
                              disabled={
                                busyId === `pin-${zone.id}` ||
                                !pinEntry.pincodes.trim()
                              }
                            >
                              {busyId === `pin-${zone.id}` ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Plus className="h-4 w-4" />
                              )}
                              <span>Add PIN</span>
                            </Button>
                          </div>
                        </form>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "settings" && (
        <Card>
          <CardHeader className="border-b border-line pb-4">
            <CardTitle className="text-base">
              Sakoli Showroom Pickup &amp; Unconfigured PIN Behaviour
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-5">
            <form onSubmit={handleSaveSettings} className="space-y-5">
              <label className="flex cursor-pointer items-start gap-3 rounded-token-md border border-line bg-canvas p-4">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={settings.storePickupEnabled}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      storePickupEnabled: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 accent-brand-primary"
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-ink-primary">
                    Enable Free Showroom Pickup (Sakoli)
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Allows both guest and registered customers to choose ₹0
                    pickup at Gonal showroom, Sakoli during checkout.
                  </p>
                </div>
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="ds-pickup-label"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    Checkout Pickup Option Title
                  </label>
                  <Input
                    id="ds-pickup-label"
                    disabled={!canEdit}
                    required
                    value={settings.storePickupLabel}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        storePickupLabel: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="ds-pickup-address"
                    className="block text-xs font-semibold text-ink-primary"
                  >
                    Showroom Pickup Address
                  </label>
                  <Input
                    id="ds-pickup-address"
                    disabled={!canEdit}
                    required
                    value={settings.storePickupAddress}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        storePickupAddress: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="ds-pickup-notes"
                  className="block text-xs font-semibold text-ink-primary"
                >
                  Customer Pickup Instructions
                </label>
                <textarea
                  id="ds-pickup-notes"
                  disabled={!canEdit}
                  rows={2}
                  value={settings.storePickupInstructions}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      storePickupInstructions: e.target.value,
                    }))
                  }
                  className="w-full rounded-token-md border border-line bg-canvas px-3 py-2 text-sm text-ink-primary focus:border-brand-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1 border-t border-line pt-4">
                <label
                  htmlFor="ds-unlisted-msg"
                  className="block text-xs font-semibold text-ink-primary"
                >
                  Message for Unconfigured PIN Codes
                </label>
                <p className="text-xs text-ink-secondary">
                  Shown whenever a customer enters a PIN code not yet added to
                  any active delivery area. Unconfigured PINs are never silently
                  assumed serviceable.
                </p>
                <textarea
                  id="ds-unlisted-msg"
                  disabled={!canEdit}
                  rows={3}
                  required
                  value={settings.unlistedPincodeMessage}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      unlistedPincodeMessage: e.target.value,
                    }))
                  }
                  className="w-full rounded-token-md border border-line bg-canvas px-3 py-2 text-sm text-ink-primary focus:border-brand-primary focus:outline-none"
                />
              </div>

              {canEdit && (
                <Button
                  type="submit"
                  variant="accent"
                  disabled={savingSettings}
                >
                  {savingSettings ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>Save Delivery &amp; Pickup Settings</span>
                </Button>
              )}
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
