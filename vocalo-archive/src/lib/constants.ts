// 楽曲の状態。増やすときはここに追加し、src/components/Status.astro にアイコンを足す
export const STATUSES = ['完全削除', '非公開', '再投稿あり'] as const;
export type Status = (typeof STATUSES)[number];

export const SITE_NAME = '削除曲アーカイブ';
export const SITE_DESCRIPTION = 'ボカロPの削除された楽曲を記録するアーカイブ';
