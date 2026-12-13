// サイト名と説明。ここを変えると全ページに反映される
export const SITE_NAME = '失われたVOCALOID WIKI';
export const SITE_DESCRIPTION = 'ボカロPの削除された楽曲を記録するWiki';

// 管理画面（scripts/admin）も、このファイルの配列を読み取って使う。配列は1行で書くこと

// 楽曲の発掘状況（発掘が進む順）
export const STATUSES = ['未発掘', '一部発掘', '映像発掘', '音源発掘', '発掘済み'] as const;
export type Status = (typeof STATUSES)[number];
// 発掘状況の色（集計や一覧の四角）
export const STATUS_COLORS: Record<Status, string> = { 未発掘: '#ffffff', 一部発掘: '#ffd43d', 映像発掘: '#9a9a9a', 音源発掘: '#5e5e5e', 発掘済み: '#1a1a1c' };

// ボカロPの活動状況
export const ACTIVITIES = ['活動中', '活動休止', '引退', '更新停止', '不明'] as const;
export type Activity = (typeof ACTIVITIES)[number];

// リンクの種類と状態
export const LINK_KINDS = ['アカウント', '関連リンク'] as const;
export const LINK_STATES = ['利用可能', '削除済み', '凍結', '非公開', '更新停止'] as const;
export type LinkState = (typeof LINK_STATES)[number];
// 押せないリンクとして表示する状態
export const DEAD_STATES: readonly LinkState[] = ['削除済み', '凍結', '非公開'];

// 投稿先ごとの状態
export const POST_STATES = ['削除済み', '非公開', '閲覧可能'] as const;

// 関連する曲の種類（「この曲の〇〇」として読む）
// リメイク版: この曲を作り直した別の曲 / リメイク元: この曲の作り直す前の曲 / 原曲: この曲がカバーした元の曲
export const RELATIONS = ['リメイク版', 'リメイク元', '原曲'] as const;
export type Relation = (typeof RELATIONS)[number];

// 関連リンクとして扱うサイト（URL のドメインで判定。管理画面にも同じ一覧がある）
export const INFO_DOMAINS = ['atwiki.jp', 'vocadb.net', 'utaitedb.net', 'dic.nicovideo.jp', 'dic.pixiv.net', 'wikipedia.org', 'fandom.com'];
