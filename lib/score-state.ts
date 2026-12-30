// A job is scored once, by Deckhand or a bot. Either field means it already was. Client-safe.
export const isUnscored = (job: { fit?: string; scoreRationale?: string }): boolean => !job.fit && !job.scoreRationale;
