// ===== 管理画面の入力候補（表記揺れを減らすため） =====
// サイトでは使わない。管理画面が読み取って、入力欄の候補や自動の直しに使う
// どれも1行で書く（管理画面がこの形のまま読み取るため）。候補を足すときは '〇〇', を書き足す
export const VOCAL_PRESETS = ['初音ミク', '鏡音リン', '鏡音レン', '巡音ルカ', 'MEIKO', 'KAITO', 'GUMI', 'IA', '結月ゆかり', '神威がくぽ', '重音テト', 'v flower', '可不', '星界', '裏命', '歌愛ユキ', '猫村いろは', 'Lily', 'CUL', 'MAYU', 'Fukase', 'ONE', '音街ウナ', '東北きりたん', '初音ミク（英語）'];
// 使用音源の別の書き方 → 正式な書き方（「別の書き方=正式な書き方」）。保存するときに自動で直す
export const VOCAL_ALIASES = ['ミク=初音ミク', '初音ミクV3=初音ミク', '初音ミク V3=初音ミク', '初音ミクV4X=初音ミク', '初音ミク V4X=初音ミク', '初音ミクNT=初音ミク', 'Hatsune Miku=初音ミク', 'リン=鏡音リン', 'レン=鏡音レン', 'ルカ=巡音ルカ', 'Megpoid=GUMI', 'メグッポイド=GUMI', 'グミ=GUMI', 'がくぽ=神威がくぽ', 'がくっぽいど=神威がくぽ', 'テト=重音テト', 'ゆかり=結月ゆかり', 'flower=v flower', 'カイト=KAITO', 'メイコ=MEIKO', 'イア=IA'];
// 投稿先の名前
export const HOST_PRESETS = ['ニコニコ動画', 'YouTube', 'piapro', 'SoundCloud', 'bilibili', 'X（旧Twitter）', 'TikTok', 'Bandcamp'];
// 発掘元の名前
export const SOURCE_PRESETS = ['週刊VOCALOIDランキング #', '日刊VOCALOIDランキング', '転載動画（YouTube）', '転載動画（ニコニコ動画）', '配布ファイル', 'Wayback Machine', 'CD・アルバム', '個人の保存', 'メドレー動画'];
// リンクの名前（曲の関連リンク・ボカロPのリンク）
export const LINK_LABEL_PRESETS = ['ニコニコ動画', 'YouTube', 'X（旧Twitter）', 'piapro', 'SoundCloud', 'bilibili', 'ブログ', '公式サイト', 'VocaDB', '初音ミクwiki', 'ニコニコ大百科', 'ピクシブ百科事典', 'Wikipedia', 'BOOTH', 'Bandcamp', 'lit.link'];
// 出来事の年表の定型文（〇〇 の部分は書き換える）
export const EVENT_PRESETS = ['デビュー', '活動休止を告知', '活動を再開', '引退を告知', '名義を〇〇に変更', '最後の投稿', '全曲を削除', 'ニコニコ動画のアカウントが削除される', 'YouTubeのチャンネルが削除される', 'Xのアカウントが凍結される', 'Xのアカウントが削除される', 'piapro のアカウントが削除される'];
