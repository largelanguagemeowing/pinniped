// a link to a user, room or event, written as a matrix.to URL or a matrix: URI
export type MatrixLink =
  | { type: 'user'; userId: string }
  | { type: 'room'; roomIdOrAlias: string; viaServers?: string[] }
  | { type: 'event'; roomIdOrAlias: string; eventId: string; viaServers?: string[] };
