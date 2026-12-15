// サイト名と説明。ここを変えると全ページに反映される
export const SITE_NAME = '失われたVOCALOID WIKI';
export const SITE_DESCRIPTION = 'ボカロPの削除された楽曲を記録するWiki';
// トップの説明文の続き（記録の方針）。空にすると表示しない
export const SITE_POLICY = '投稿サイトから削除・非公開になったボカロ曲を、ボカロPごとにまとめています。曲名だけがわかっている曲も記録し、音源や映像が見つかったものは「発掘状況」として残します。新しい情報が見つかるたびに、少しずつ書き足しています。';
// トップの「このWikiについて」の文章。段落ごとに1つずつ書く。空の配列にすると表示しない
export const SITE_ABOUT = ['このWikiは、投稿サイトから消えたボカロ曲の記録です。「発掘」は、消えた曲の音源や映像が、転載や配布ファイル、ランキング動画などから見つかることを指します。'];
// 発掘状況の意味（トップの「このWikiについて」に出す）
export const STATUS_HELP: Record<string, string> = { 未発掘: 'まだ何も見つかっていない', 一部発掘: 'ランキング動画などに一部だけ残っている', 映像発掘: '映像だけ見つかっている', 音源発掘: '音源だけ見つかっている', 発掘済み: '音源と映像の両方が見つかっている' };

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
