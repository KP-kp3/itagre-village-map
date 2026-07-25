import type { Spot as SpotRow } from "@/types/database";
import type { Spot } from "@/types/village";

// 一覧表示の「登録者」欄用に、profiles.discord_usernameをjoinして取得したもの。
// spots-villagers間は直接の外部キーが無くPostgRESTで一括embedできないため、
// 村民名(dog_name)が分かる場合は呼び出し側がregistrantDogNameとして別途渡す
export type SpotRowWithRegistrant = SpotRow & {
  profiles: { discord_username: string } | null;
};

export function spotToVillageSpot(
  row: SpotRowWithRegistrant,
  registrantDogName?: string | null,
): Spot {
  return {
    id: row.id,
    userId: row.user_id,
    category: row.category,
    name: row.name,
    prefecture: row.prefecture,
    description: row.description ?? "",
    position: [row.lat, row.lng],
    createdAt: row.created_at,
    // マップに登録済みなら村民名を優先し、未登録ならDiscordユーザー名にフォールバックする
    registrantName: registrantDogName ?? row.profiles?.discord_username ?? null,
  };
}
