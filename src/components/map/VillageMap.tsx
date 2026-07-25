"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import type { Resident, Spot } from "@/types/village";
import {
  createMarkerElement,
  residentIconConfig,
  spotIconConfig,
} from "./markerIcons";
import { loadBrandedStyle } from "@/lib/mapBrandStyle";
import LocationSearchBox from "./LocationSearchBox";
import { SelectionAwareZoomControl } from "./SelectionAwareZoomControl";

// 九州〜北海道の日本列島がちょうど画面に収まる範囲（[lng, lat]の順）
// fitBoundsで指定するため、画面比率（PC/スマホ）が変わっても常に「日本全体」を維持できる
// ピン設置フロー(PinPlacementFlow)の全画面マップでも同じ範囲を使うためexportする
export const JAPAN_BOUNDS: [[number, number], [number, number]] = [
  [128.5, 31],
  [146, 45.5],
];

// ピン選択時、下部のPopupCardに隠れないよう選択地点を画面やや上寄りに寄せる
const SELECT_PAN_OFFSET: [number, number] = [0, -120];

// Map初期化時のmaxZoomと合わせる(PopupCardの「この場所へズーム」ボタン用)
const MAX_ZOOM = 17;

type Props = {
  residents: Resident[];
  spots: Spot[];
  selectedId: string | null;
  onSelectResident: (resident: Resident) => void;
  onSelectSpot: (spot: Spot) => void;
  // trueの場合のみ、検索結果ピンから直接スポット登録を始められるボタンを出す
  // (スポット登録自体がログイン必須のため、ヘッダーのボタンと同様に未ログイン時は出さない)
  canRegisterSpot?: boolean;
  onRegisterSpot?: (lat: number, lng: number) => void;
  // PopupCardの「この場所へズーム」ボタンが押されるたびに値が変わり、
  // 選択中ピンの位置で最大ズームまで寄せる(bottom-rightのズームボタンはPopupCardが
  // 画面下半分を覆うモバイルだと押せなくなるため、常に見えるPopupCard側にボタンを置いている)
  zoomToSelectedSignal?: number;
};

type MarkerEntry = {
  marker: maplibregl.Marker;
  inner: HTMLElement;
  outer: HTMLElement;
  lngLat: [number, number];
};

export default function VillageMap({
  residents,
  spots,
  selectedId,
  onSelectResident,
  onSelectSpot,
  canRegisterSpot = false,
  onRegisterSpot,
  zoomToSelectedSignal,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersById = useRef<Map<string, MarkerEntry>>(new Map());
  // 場所検索の結果地点を示す仮ピン。村民/スポットの実データではないため
  // markersByIdとは別管理にし、次の検索時に前回分を消して1本だけ表示する
  const searchMarkerRef = useRef<maplibregl.Marker | null>(null);
  // ズームボタンが選択中ピンを軸に拡大縮小できるよう、最新の選択ピン座標を保持する
  const selectedLngLatRef = useRef<[number, number] | null>(null);
  const [searchResult, setSearchResult] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  // クリック時のハンドラが常に最新のresident/spotを参照できるよう、
  // マーカー作成時ではなくクリック時にここから引く(データ更新のたびにリスナーを付け替える必要がなくなる)
  const dataById = useRef<
    Map<
      string,
      { type: "resident"; data: Resident } | { type: "spot"; data: Spot }
    >
  >(new Map());
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;

    let cancelled = false;
    let map: maplibregl.Map | null = null;

    loadBrandedStyle().then((style) => {
      if (cancelled || !containerRef.current) return;

      map = new maplibregl.Map({
        container: containerRef.current,
        style,
        bounds: JAPAN_BOUNDS,
        fitBoundsOptions: { padding: 16 },
        minZoom: 4,
        maxZoom: 17,
        attributionControl: { compact: true },
      });
      mapRef.current = map;

      map.on("error", (e) => console.error("maplibre error:", e.error));
      map.addControl(
        new SelectionAwareZoomControl(
          () => selectedLngLatRef.current ?? undefined,
        ),
        "bottom-right",
      );

      setMapReady(true);
    });

    const entries = markersById.current;
    const dataMap = dataById.current;
    return () => {
      cancelled = true;
      entries.forEach((entry) => entry.marker.remove());
      entries.clear();
      dataMap.clear();
      searchMarkerRef.current?.remove();
      searchMarkerRef.current = null;
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  // residents/spotsの変化に追従してマーカーを増減・更新する
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const entries = markersById.current;
    const nextIds = new Set<string>();

    dataById.current.clear();
    for (const resident of residents) {
      dataById.current.set(resident.id, { type: "resident", data: resident });
    }
    for (const spot of spots) {
      dataById.current.set(spot.id, { type: "spot", data: spot });
    }

    for (const resident of residents) {
      nextIds.add(resident.id);
      const [lat, lng] = resident.position;
      upsertMarker(resident.id, [lng, lat], residentIconConfig, () => {
        const current = dataById.current.get(resident.id);
        if (current?.type === "resident") onSelectResident(current.data);
      });
    }

    for (const spot of spots) {
      nextIds.add(spot.id);
      const [lat, lng] = spot.position;
      upsertMarker(spot.id, [lng, lat], spotIconConfig, () => {
        const current = dataById.current.get(spot.id);
        if (current?.type === "spot") onSelectSpot(current.data);
      });
    }

    for (const [id, entry] of entries) {
      if (!nextIds.has(id)) {
        entry.marker.remove();
        entries.delete(id);
      }
    }

    function upsertMarker(
      id: string,
      lngLat: [number, number],
      config: typeof residentIconConfig | typeof spotIconConfig,
      onClick: () => void,
    ) {
      const existing = entries.get(id);
      if (existing) {
        if (
          existing.lngLat[0] !== lngLat[0] ||
          existing.lngLat[1] !== lngLat[1]
        ) {
          existing.marker.setLngLat(lngLat);
          existing.lngLat = lngLat;
        }
        return;
      }
      const { outer, inner } = createMarkerElement(config);
      outer.addEventListener("click", onClick);
      const marker = new maplibregl.Marker({ element: outer, anchor: "bottom" })
        .setLngLat(lngLat)
        .addTo(map!);
      entries.set(id, { marker, inner, outer, lngLat });
    }
    // onSelectResident/onSelectSpotは呼び出し側で毎回新しい関数になり得るため依存に含めない
    // (dataById経由でクリック時に最新のresident/spotを都度参照するため問題ない)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [residents, spots, mapReady]);

  useEffect(() => {
    const entries = markersById.current;
    for (const [id, entry] of entries) {
      const isSelected = id === selectedId;
      entry.inner.classList.toggle("marker-selected", isSelected);
      // DOM要素へのimperativeなスタイル操作であり、refそのものの差し替えではないため問題ない
      // eslint-disable-next-line react-hooks/immutability
      entry.outer.style.zIndex = isSelected ? "500" : "";
    }

    const map = mapRef.current;
    const selected = selectedId ? entries.get(selectedId) : undefined;
    selectedLngLatRef.current = selected?.lngLat ?? null;
    if (map && selected) {
      map.easeTo({
        center: selected.lngLat,
        offset: SELECT_PAN_OFFSET,
        duration: 700,
        easing: (t) => 1 - (1 - t) * (1 - t) * (1 - t),
      });
    }
  }, [selectedId]);

  // PopupCardの「この場所へズーム」ボタン用。signalの値自体には意味が無く、
  // 変化したことだけを検知する（selectedIdは最新の選択ピンを都度参照するだけなので依存に含めない）
  useEffect(() => {
    if (zoomToSelectedSignal === undefined) return;
    const map = mapRef.current;
    const selected = selectedId
      ? markersById.current.get(selectedId)
      : undefined;
    if (map && selected) {
      map.easeTo({
        center: selected.lngLat,
        offset: SELECT_PAN_OFFSET,
        zoom: MAX_ZOOM,
        duration: 700,
        easing: (t) => 1 - (1 - t) * (1 - t) * (1 - t),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomToSelectedSignal]);

  return (
    <>
      <div ref={containerRef} className="h-dvh w-dvw" />
      <LocationSearchBox
        onFound={(lat, lng) => {
          const map = mapRef.current;
          if (!map) return;
          searchMarkerRef.current?.remove();
          searchMarkerRef.current = new maplibregl.Marker()
            .setLngLat([lng, lat])
            .addTo(map);
          setSearchResult({ lat, lng });
          map.flyTo({
            center: [lng, lat],
            zoom: 14,
            duration: 1000,
          });
        }}
      />

      {canRegisterSpot && searchResult && onRegisterSpot && (
        <div className="fixed left-4 top-36 z-[1050]">
          <button
            type="button"
            onClick={() => {
              searchMarkerRef.current?.remove();
              searchMarkerRef.current = null;
              setSearchResult(null);
              onRegisterSpot(searchResult.lat, searchResult.lng);
            }}
            className="flex items-center gap-1.5 rounded-full bg-sage px-4 py-2 text-xs font-semibold text-cream shadow-[0_8px_24px_-8px_rgba(58,51,44,0.35)] transition hover:bg-sage-dark"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 21s7-7.2 7-12a7 7 0 1 0-14 0c0 4.8 7 12 7 12Z" />
              <circle cx="12" cy="9" r="2.5" />
            </svg>
            この場所をスポット登録
          </button>
        </div>
      )}
    </>
  );
}
