/** Wire-level contracts for the Supabase API after migrations 001–003.
 * Generated catalog types must supplement these hand-maintained JSON contracts.
 * Values from network/JSON are unknown until runtime-validated.
 */
export type Locale = 'ro' | 'en';
export type AuthProvider = 'google' | 'apple' | 'azure' | 'facebook' | 'x';
export type Pool = 'practice' | 'ranked';
export type Difficulty = 1 | 2 | 3 | 4 | 5;
export type Avatar = 'fox' | 'owl' | 'panda' | 'cat' | 'dragon' | 'rabbit';
export type Period = 'weekly' | 'monthly' | 'all';
export type Badge = 'first' | 'five' | 'explorer' | 'master' | 'perfect';
/** Wire UUID; validate format at external boundaries; never derive from email. */
export type UUID = string;
/** ISO 8601 timestamp (timestamptz on the server). */
export type Timestamp = string;
/** SQL int/bigint JSON numeric value; validate Number.isSafeInteger and ranges. */
export type Integer = number;
export type Choice = { id: string; text: string };
type QuestionBase = { id: string; difficulty: Difficulty; category: string; prompt: string; hint?: string };
type Explained = { explanation: string };
export type Question =
 | (QuestionBase & Explained & { type: 'spelling'; answer: string; options?: never; correct?: never })
 | (QuestionBase & Explained & { type: 'single'; options: Choice[]; correct: string; answer?: never })
 | (QuestionBase & Explained & { type: 'multiple'; options: Choice[]; correct: string[]; answer?: never });
type NoSolution = { answer?: never; correct?: never; explanation?: never };
export type PublicQuestion =
 | (QuestionBase & NoSolution & { type: 'spelling'; options?: never })
 | (QuestionBase & NoSolution & { type: 'single' | 'multiple'; options: Choice[] });
export type QuestionPack = { schemaVersion: 1; locale: Locale; name: string; questions: Question[] };
export type Profile = { id: UUID; nickname: string; avatar: Avatar; visible: boolean };
export type Progress = { xp: Integer; level: Difficulty; attempts: Integer; correct: Integer; streak: Integer; bestStreak: Integer; completedRounds: Integer; badges: Badge[] };
export type Activity = { progress: Progress; categories: { category: string; attempts: Integer; correct: Integer }[]; days: { day: string; attempts: Integer; xp: Integer }[] };
export type LeaderboardEntry = { nickname: string; avatar: Avatar; score: Integer };
type Round = { session: UUID; count: Integer; correct: Integer; xp: Integer; progress: Progress };
export type NextQuestion = Round & ({ number: Integer; question: PublicQuestion; assisted: boolean; finished?: never } | { finished: true; number?: never; question?: never; assisted?: never });
export type Submission = { correct: boolean; points: Integer; rankedPoints: Integer; answer: string; explanation: string; count: Integer; roundCorrect: Integer; roundXP: Integer; finished: boolean; progress: Progress };
export type ProfileExport = {
 profile: Profile & { authorization_version: string; authorized_at: Timestamp; created_at: Timestamp };
 progress: { profile_id: UUID; language: Locale; xp: Integer; level: Difficulty; attempts: Integer; correct: Integer; streak: Integer; wrong_streak: Integer; best_streak: Integer; completed_rounds: Integer; perfect_rounds: Integer }[];
 sessions: { id: UUID; profile_id: UUID; language: Locale; created_at: Timestamp; closed_at: Timestamp | null; count: Integer; correct: Integer; xp: Integer; pending_assisted: boolean; issued_at: Timestamp | null; bank_revision: Integer }[];
 attempts: { session_id: UUID; ordinal: Integer; profile_id: UUID; language: Locale; question_id: string; category: string; correct: boolean; points: Integer; ranked_points: Integer; assisted: boolean; created_at: Timestamp }[];
};
export type Category = { id: string; ro: string; en: string; revision: Integer };
export type Draft = { pack: QuestionPack | null; revision: Integer; publishedRevision: Integer | null; updatedAt: Timestamp | null };
export type SavedDraft = { revision: Integer; publishedRevision: Integer | null; updatedAt: Timestamp };
export type Release = { revision: Integer; count: Integer };
export type PracticeManifest = { revision: Integer | null; categories: Record<string,string> };
export type PracticePublisherRequest = { language: Locale; revision: Integer };
type NoArgs = Record<string, never>;
type ProfileArg = { p_profile: UUID };
type LanguageArg = { p_language: Locale };
type PoolArg = LanguageArg & { p_pool: Pool };
type RevisionArg = LanguageArg & { p_expected_revision: Integer };
type Call<A,R> = { Args: A; Returns: R };
/** RPCs returning SQL void have no result payload (SDK data null). */
export interface RpcContract {
 lv_profiles: Call<NoArgs, Profile[]>;
 lv_create_profile: Call<{ p_avatar: Avatar; p_authorized: boolean }, Profile>;
 lv_visibility: Call<ProfileArg & { p_visible: boolean }, null>;
 lv_delete_profile: Call<ProfileArg, null>;
 lv_delete_account: Call<NoArgs, null>;
 lv_activity: Call<ProfileArg & LanguageArg, Activity>;
 lv_export: Call<ProfileArg, ProfileExport>;
 lv_leaderboard: Call<LanguageArg & { p_period: Period }, LeaderboardEntry[]>;
 lv_next: Call<ProfileArg & LanguageArg & { p_session?: UUID | null }, NextQuestion>;
 lv_assist: Call<ProfileArg & { p_session: UUID; p_number: Integer }, string[]>;
 lv_submit: Call<ProfileArg & { p_session: UUID; p_number: Integer; p_question: string; p_answer: string | string[] }, Submission>;
 lv_is_question_admin: Call<NoArgs, boolean>;
 lv_admin_read_pack: Call<PoolArg, Draft>;
 lv_admin_save_pack: Call<PoolArg & { p_pack: QuestionPack; p_expected_revision: Integer }, SavedDraft>;
 lv_admin_publish_ranked: Call<RevisionArg, Release>;
 lv_admin_categories: Call<NoArgs, Category[]>;
 lv_admin_save_category: Call<{ p_id: string; p_ro: string; p_en: string; p_expected_revision: Integer }, Category>;
 lv_admin_prepare_practice: Call<RevisionArg, { revision: Integer; pack: QuestionPack }>;
 lv_admin_finish_practice: Call<RevisionArg, Release>;
 lv_practice_manifest: Call<LanguageArg, PracticeManifest>;
}
export type RpcName = keyof RpcContract;
export type RpcArgs<K extends RpcName> = RpcContract[K]['Args'];
export type RpcResult<K extends RpcName> = RpcContract[K]['Returns'];
