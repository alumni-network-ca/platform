"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BellRing, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { format } from "@/lib/i18n";
import {
  deviceState,
  forgetThisDevice,
  thisDeviceId,
  turnOn,
  type DeviceState,
} from "@/lib/notifications/device";
import type { NotificationType } from "@/lib/notifications/types";
import { openInstallGuide } from "@/lib/pwa/install-client";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { panel, sectionTitle } from "@/components/alumni/parts";
import { useLanguage } from "@/components/LanguageProvider";

type Device = { id: string; label: string; created_at: string; last_success_at: string | null };

/** The settings page's interactive parts (docs/design/notifications.md §3). Writes go through the person's session. */
export function NotificationSettings({
  institutionId,
  locale,
  types,
  devices,
}: {
  institutionId: string;
  locale: "en" | "fr";
  types: { type: NotificationType; push: boolean; email: boolean | null }[];
  devices: Device[];
}) {
  const { t } = useLanguage();
  const s = t.notifications;
  const router = useRouter();
  const [state, setState] = useState<DeviceState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [mine, setMine] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  // "{type}:push" / "{type}:email" → on.
  const [switches, setSwitches] = useState(
    () =>
      new Map(
        types.flatMap((row) => [
          [`${row.type}:push`, row.push],
          ...(row.email === null ? [] : [[`${row.type}:email`, row.email] as const]),
        ]),
      ),
  );

  useEffect(() => {
    void deviceState().then(setState);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads local storage once mounted
    setMine(thisDeviceId());
  }, []);

  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(locale === "fr" ? "fr-CA" : "en-CA", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

  async function toggleDevice() {
    setBusy(true);
    setFailed(false);
    try {
      if (state === "on") {
        await forgetThisDevice();
        setState(await deviceState());
      } else {
        setState(await turnOn(institutionId));
      }
      setMine(thisDeviceId());
      startTransition(() => router.refresh());
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  async function setChannel(type: NotificationType, channel: "push" | "email", on: boolean) {
    const key = `${type}:${channel}`;
    setFailed(false);
    setSwitches((current) => new Map(current).set(key, on));
    const client = createClient();
    const { error } =
      channel === "push"
        ? await client.rpc("set_notification_push", {
            p_inst: institutionId,
            p_type: type,
            p_push: on,
          })
        : await client.rpc("set_notification_email", {
            p_inst: institutionId,
            p_type: type,
            p_email: on,
          });
    if (error) {
      setSwitches((current) => new Map(current).set(key, !on));
      setFailed(true);
    }
  }

  async function remove(id: string) {
    setFailed(false);
    if (id === mine) {
      await forgetThisDevice();
      setState(await deviceState());
    } else {
      const { error } = await createClient().rpc("remove_push_subscription", { p_id: id });
      if (error) return setFailed(true);
    }
    startTransition(() => router.refresh());
  }

  const deviceText =
    state === "on"
      ? s.deviceOn
      : state === "off"
        ? s.deviceOff
        : state === "blocked"
          ? s.deviceBlocked
          : state === "install-first"
            ? s.deviceInstallFirst
            : s.deviceUnsupported;

  return (
    <>
      <section
        className={cn(panel, "p-5")}
        aria-labelledby="device-title"
        data-device={state ?? ""}
      >
        <div className="flex flex-wrap items-center gap-4">
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-white"
          >
            <BellRing size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="device-title" className={sectionTitle}>
              {s.deviceTitle}
            </h2>
            {/* Announced when it changes after a tap. */}
            <p className="mt-0.5 text-sm text-muted-foreground" aria-live="polite">
              {state && deviceText}
            </p>
          </div>
          {(state === "on" || state === "off") && (
            <Button
              variant={state === "on" ? "secondary" : "default"}
              loading={busy}
              onClick={() => void toggleDevice()}
            >
              {state === "on" ? s.turnOff : s.turnOn}
            </Button>
          )}
          {state === "install-first" && (
            <Button variant="secondary" onClick={openInstallGuide}>
              {s.showMeHow}
            </Button>
          )}
        </div>
        {failed && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {s.failed}
          </p>
        )}
      </section>

      <section className={cn(panel, "p-5")} aria-labelledby="types-title">
        <h2 id="types-title" className={sectionTitle}>
          {s.typesTitle}
        </h2>
        {/* Column heads for the two switches; each switch also carries its full name. */}
        <div
          aria-hidden="true"
          className="mt-3 flex justify-end gap-3 text-xs font-bold tracking-[0.04em] text-muted-foreground uppercase"
        >
          <span className="w-12 text-center">{s.emailColumn}</span>
          <span className="w-12 text-center">{s.pushColumn}</span>
        </div>
        <ul className="divide-y">
          {types.map(({ type }) => {
            const email = switches.get(`${type}:email`);
            return (
              <li key={type} data-type={type} className="flex items-center gap-3 py-3">
                <span className="min-w-0 flex-1 text-base">{s.types[type]}</span>
                {email === undefined ? (
                  <span
                    className="w-12 text-center text-muted-foreground"
                    title={s.noEmail}
                    aria-label={s.noEmail}
                    role="img"
                  >
                    —
                  </span>
                ) : (
                  <Switch
                    on={email}
                    label={format(s.switchLabel, { type: s.types[type], channel: s.emailColumn })}
                    onChange={(on) => void setChannel(type, "email", on)}
                  />
                )}
                <Switch
                  on={switches.get(`${type}:push`) ?? false}
                  label={format(s.switchLabel, { type: s.types[type], channel: s.pushColumn })}
                  onChange={(on) => void setChannel(type, "push", on)}
                />
              </li>
            );
          })}
        </ul>
      </section>

      <section className={cn(panel, "p-5")} aria-labelledby="devices-title">
        <h2 id="devices-title" className={sectionTitle}>
          {s.devicesTitle}
        </h2>
        {devices.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{s.noDevices}</p>
        ) : (
          <ul className="mt-3 divide-y">
            {devices.map((device) => {
              const name = device.label || s.unknownDevice;
              return (
                <li key={device.id} className="flex items-center gap-3 py-3">
                  <Smartphone size={20} aria-hidden className="shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {name}
                      {device.id === mine && (
                        <span className="ml-2 rounded-full bg-info-soft px-2 py-0.5 text-xs font-bold text-info">
                          {s.thisDevice}
                        </span>
                      )}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {format(s.added, { date: date(device.created_at) })}
                      {device.last_success_at &&
                        ` · ${format(s.lastSent, { date: date(device.last_success_at) })}`}
                    </span>
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={format(s.removeLabel, { device: name })}
                    onClick={() => void remove(device.id)}
                  >
                    {s.remove}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

/** An on/off switch (docs/design/notifications.md §3), named by `label`. */
function Switch({
  on,
  label,
  onChange,
}: {
  on: boolean;
  label: string;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn(
        "relative h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        on ? "bg-primary" : "bg-muted-foreground/40",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform",
          on && "translate-x-5",
        )}
      />
    </button>
  );
}
