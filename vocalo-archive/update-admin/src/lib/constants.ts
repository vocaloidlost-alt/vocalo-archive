// 楽曲の状態。増やすときはここに追加し、src/components/Status.astro にアイコンを足す
// 管理画面（scripts/admin）もこの行を読み取って使う
export const STATUSES = ['完全削除', '非公開', '再投稿あり'] as const;
export type Status = (typeof STATUSES)[number];

export const SITE_NAME = '削除曲アーカイブ';
export const SITE_DESCRIPTION = 'ボカロPの削除された楽曲を記録するアーカイブ';

// 関連する曲の種類（「この曲の〇〇」として読む）
// リメイク版: この曲を作り直した別の曲 / リメイク元: この曲の作り直す前の曲 / 原曲: この曲がカバーした元の曲
export const RELATIONS = ['リメイク版', 'リメイク元', '原曲'] as const;
export type Relation = (typeof RELATIONS)[number];
