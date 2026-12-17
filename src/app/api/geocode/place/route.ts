import { NextRequest, NextResponse } from "next/server";
import { rejectIfNotMember } from "@/lib/supabase/requireMember";

// Google の placeId は英数字・ハイフン・アンダースコアのみ。それ以外や極端に長い値は弾く
const PLACE_ID_PATTERN = /^[A-Za-z0-9_-]{1,300}$/;

// サジェスト(オートコンプリート候補)をユーザーが選んだ後に、その座標を取得するAPI。
// Google Places Autocompleteのレスポンスには座標が含まれないため、
// 選択されたplaceIdでPlace Details (New) を別途呼ぶ必要がある
const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY;

export async function GET(request: NextRequest) {
  const placeId = request.nextUrl.searchParams.get("placeId")?.trim();
  if (!placeId || !PLACE_ID_PATTERN.test(placeId) || !GOOGLE_PLACES_API_KEY) {
    return NextResponse.json({ result: null });
  }
  const rejected = await rejectIfNotMember();
  if (rejected) return rejected;

  const res = await fetch(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=ja`,
    {
      headers: {
        "X-Goog-Api-Key": GOOGLE_PLACES_API_KEY,
        "X-Goog-FieldMask": "displayName,location",
      },
    },
  );
  if (!res.ok) return NextResponse.json({ result: null });

  const data = await res.json();
  if (!data.location) return NextResponse.json({ result: null });
  return NextResponse.json({
    result: {
      lat: data.location.latitude,
      lng: data.location.longitude,
      label: data.displayName?.text ?? "",
    },
  });
}
