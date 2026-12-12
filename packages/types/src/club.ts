export const CLUB_CHECKPOINTS = [0, 25, 50, 75, 100] as const;
export interface ClubSummary {
  id: number;
  name: string;
  host: boolean;
}
export interface ClubSelection {
  id: number;
  bookId: number;
  title: string;
}
export interface ClubRoom extends ClubSummary {
  readers: number;
  ballot: (ClubSelection & { votes: number; mine: boolean })[];
  current:
    | (ClubSelection & {
        finishBy: string | null;
        progress: number;
        posts: { id: number; author: string; body: string; checkpoint: number; postedAt: string }[];
      })
    | null;
  restricted: boolean;
}
