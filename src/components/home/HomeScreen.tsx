"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Header from "@/components/layout/Header";
import PopupCard from "@/components/map/PopupCard";
import ListPanel from "@/components/list/ListPanel";
import WelcomeOverlay from "@/components/welcome/WelcomeOverlay";
import AccessDeniedNotice from "@/components/auth/AccessDeniedNotice";
import InAppBrowserNotice from "@/components/auth/InAppBrowserNotice";
import MemberCheckNotice from "@/components/auth/MemberCheckNotice";
import { useAuth } from "@/components/auth/AuthProvider";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { villagerToResident } from "@/lib/villagerToResident";
import {
  spotToVillageSpot,
  type SpotRowWithRegistrant,
} from "@/lib/spotToVillageSpot";
import type { SelectedMapItem, Resident, Spot } from "@/types/village";
import type { Villager } from "@/types/database";

const VillageMap = dynamic(() => import("@/components/map/VillageMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh w-dvw items-center justify-center bg-sand text-sm text-ink-soft">
      地図を読み込んでいます…
    </div>
  ),
});

const PinPlacementFlow = dynamic(
  () => import("@/components/map/PinPlacementFlow"),
  {
    ssr: false,
  },
);

const SpotFormFlow = dynamic(() => import("@/components/map/SpotFormFlow"), {
  ssr: false,
});

export default function HomeScreen() {
  const { user, villager } = useAuth();
  const [selected, setSelected] = useState<SelectedMapItem>(null);
  const [pinFlowOpen, setPinFlowOpen] = useState(false);
  const [spotFlowOpen, setSpotFlowOpen] = useState(false);
  const [editingSpot, setEditingSpot] = useState<Spot | null>(null);
  const [spotInitialPosition, setSpotInitialPosition] = useState<
    [number, number] | null
  >(null);
  const [listOpen, setListOpen] = useState(false);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [zoomToSelectedSignal, setZoomToSelectedSignal] = useState(0);

  // 村民ピン・スポットはどちらも全員分を公開表示する実データ（ダミーサンプルは廃止）。
  // villagers全件をここで1回取得し、地図表示用のresidents（ピン設置済みのみ）と、
  // スポット一覧の「登録者」欄用の村民名ルックアップの両方に使う
  // （spots-villagers間に直接の外部キーが無くPostgRESTで一括embedできないため）
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const supabase = createClient();

    Promise.all([
      supabase.from("villagers").select("*"),
      supabase.from("spots").select("*, profiles(discord_username)"),
    ]).then(([villagersResult, spotsResult]) => {
      const villagers = (villagersResult.data ?? []) as Villager[];
      setResidents(
        villagers
          .map(villagerToResident)
          .filter((r): r is Resident => r !== null),
      );

      const dogNameByUserId = new Map(
        villagers.map((v) => [v.user_id, v.dog_name]),
      );
      if (spotsResult.data) {
        setSpots(
          (spotsResult.data as unknown as SpotRowWithRegistrant[]).map((row) =>
            spotToVillageSpot(row, dogNameByUserId.get(row.user_id)),
          ),
        );
      }
    });
  }, []);

  return (
    <div className="relative h-dvh w-dvw overflow-hidden bg-cream">
      <Header
        onOpenPinFlow={() => setPinFlowOpen(true)}
        onOpenSpotFlow={() => {
          setEditingSpot(null);
          setSpotInitialPosition(null);
          setSpotFlowOpen(true);
        }}
      />
      <VillageMap
        residents={residents}
        spots={spots}
        selectedId={selected?.data.id ?? null}
        onSelectResident={(resident) =>
          setSelected({ type: "resident", data: resident })
        }
        onSelectSpot={(spot) => setSelected({ type: "spot", data: spot })}
        canRegisterSpot={!!user}
        onRegisterSpot={(lat, lng) => {
          setEditingSpot(null);
          setSpotInitialPosition([lat, lng]);
          setSpotFlowOpen(true);
        }}
        zoomToSelectedSignal={zoomToSelectedSignal}
      />
      <PopupCard
        selected={selected}
        onClose={() => setSelected(null)}
        onEditSpot={(spot) => {
          setEditingSpot(spot);
          setSpotInitialPosition(null);
          setSpotFlowOpen(true);
        }}
        onZoomToSelected={() => setZoomToSelectedSignal((n) => n + 1)}
      />

      <button
        type="button"
        onClick={() => setListOpen(true)}
        className="fixed bottom-4 left-4 z-[1050] flex items-center gap-1.5 rounded-full bg-cream px-4 py-2.5 text-sm font-semibold text-ink shadow-[0_8px_24px_-8px_rgba(58,51,44,0.35)] transition hover:bg-sand"
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
        </svg>
        一覧
      </button>

      <WelcomeOverlay />
      <AccessDeniedNotice />
      <InAppBrowserNotice />
      <MemberCheckNotice />
      <PinPlacementFlow
        open={pinFlowOpen}
        onClose={() => setPinFlowOpen(false)}
        onSaved={(resident) => {
          setResidents((prev) => {
            if (resident) {
              const exists = prev.some((r) => r.id === resident.id);
              return exists
                ? prev.map((r) => (r.id === resident.id ? resident : r))
                : [...prev, resident];
            }
            return villager ? prev.filter((r) => r.id !== villager.id) : prev;
          });
          setSelected(resident ? { type: "resident", data: resident } : null);
        }}
      />
      <SpotFormFlow
        open={spotFlowOpen}
        editingSpot={editingSpot}
        initialPosition={spotInitialPosition}
        onClose={() => setSpotFlowOpen(false)}
        onSaved={(spot) => {
          setSpots((prev) => {
            const exists = prev.some((s) => s.id === spot.id);
            return exists
              ? prev.map((s) => (s.id === spot.id ? spot : s))
              : [...prev, spot];
          });
          setSelected({ type: "spot", data: spot });
        }}
        onDeleted={(spotId) => {
          setSpots((prev) => prev.filter((s) => s.id !== spotId));
          setSelected((prev) =>
            prev?.type === "spot" && prev.data.id === spotId ? null : prev,
          );
        }}
      />
      <ListPanel
        open={listOpen}
        onClose={() => setListOpen(false)}
        residents={residents}
        spots={spots}
        onSelectResident={(resident) =>
          setSelected({ type: "resident", data: resident })
        }
        onSelectSpot={(spot) => setSelected({ type: "spot", data: spot })}
      />
    </div>
  );
}
