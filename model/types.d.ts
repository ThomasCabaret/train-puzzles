/** Data contract for the geometry-free logical engine. */
export type Id = string;
export type Direction = 1 | -1;
export interface Port { junction: Id; port: Id }
export interface Route { ports: [Id, Id]; resource?: Id }
export interface Mode { id: Id; routes: Route[] }
export interface Junction {
  id: Id;
  kind: 'buffer' | 'turnout' | 'link' | 'crossing';
  ports: Id[];
  modes: Mode[];
}
export interface Segment {
  id: Id;
  from: Port;
  to: Port;
  /** Positive integer in an explicitly chosen length unit, not a cell count. */
  length: number;
  /** Occupying a clearance lead reserves this junction route. */
  reserves?: { junction: Id; ports: [Id, Id] }[];
  admits?: {
    kinds?: ('engine' | 'wagon')[];
    excluded?: Id[];
    maxHeight?: number;
    /** Limit for one vehicle; not a total bridge-load model. */
    maxMass?: number;
  };
}
export interface Vehicle {
  id: Id;
  kind: 'engine' | 'wagon';
  length: number;
  powered?: boolean;
  front?: { coupler?: boolean };
  rear?: { coupler?: boolean };
  height?: number;
  mass?: number;
}
export interface Definition {
  version: 1;
  id: Id;
  unit?: string;
  junctions: Junction[];
  segments: Segment[];
  stock: Vehicle[];
  rules?: {
    pushing?: 'coupled' | 'contact';
    pulling?: 'coupled';
    switching?: 'implicit-free';
  };
}
export interface Member {
  vehicle: Id;
  /** Intrinsic front points towards increasing progress along the group path. */
  forward: boolean;
}
export interface PathStep { segment: Id; direction: Direction }
export type Cut = { kind: 'body'; vehicle: Id } | { kind: 'coupling'; after: Id };
export type EndpointRelation = 'any' | 'inside' | 'at-port';
export interface Group {
  id: Id;
  /** Every consecutive pair is coupled; the partition defines detached groups. */
  members: Member[];
  path: PathStep[];
  /** One event for each boundary between two consecutive path segments. */
  cuts: Cut[];
  ends?: { start?: EndpointRelation; end?: EndpointRelation };
}
export interface Occupancy { group: Id; step: number }
export interface TrackOrder {
  order: Occupancy[];
  /** 'gap' means strictly separated; 'touch' means exact contact, not coupling. */
  separation?: ('gap' | 'touch')[];
}
export interface VehicleEnd { vehicle: Id; end: 'front' | 'rear' }
export interface Constraint {
  terms: { variable: Id; coefficient: Direction }[];
  /** Binary rational, precision <= 2^-16. Variables denote existential slack. */
  bound: number;
  strict?: boolean;
}
export interface SymbolicState {
  version: 1;
  puzzle: Id;
  groups: Group[];
  tracks?: Record<Id, TrackOrder>;
  /** Only occupied junctions; free points are set implicitly by later moves. */
  locks?: Record<Id, Id>;
  contacts?: { a: VehicleEnd; b: VehicleEnd }[];
  /** Extra phase/clearance constraints; never animation coordinates. */
  guards?: Constraint[];
}
export type Goal =
  | { type: 'all'; goals: Goal[] }
  /** On the graduation grid, range names the allowed cells [start, end). */
  | { type: 'onSegment'; vehicle: Id; segment: Id; range?: [number, number]; alone?: boolean }
  | { type: 'orientation'; vehicle: Id; segment: Id; direction: Direction }
  | { type: 'coupled'; a: VehicleEnd; b: VehicleEnd }
  | { type: 'orderOnSegment'; segment: Id; direction?: Direction; order: Id[] }
  /** On the graduation grid, read the vehicles along an oriented route. */
  | { type: 'orderOnRoute'; route: PathStep[]; order: Id[] }
  /** Listed from engine/nose to tail; direction is the departure heading. */
  | { type: 'formation'; segment: Id; direction: Direction; engine?: Id; order: Id[] }
  /** Can span several segments, e.g. an Inglenook departure train. */
  | { type: 'chain'; engine?: Id; order: Id[] };

export type LogicalAction =
  | { type: 'split'; group: Id; at: number }
  | { type: 'couple'; a: { group: Id; side: 'start' | 'end' }; b: { group: Id; side: 'start' | 'end' } }
  | {
      type: 'move'; group: Id; direction: Direction;
      walk: PathStep[];
      /** First occupied path occurrence in walk, never an index on a rail. */
      tail: number;
      cuts: Cut[];
      tracks: Record<Id, TrackOrder>;
    };
export interface SlackZone {
  variables: Id[];
  feasible: boolean;
  constraints(): Constraint[];
  entails(constraint: Constraint): boolean;
  project(names: Id[]): SlackZone;
  advance(name: Id, direction: Direction): SlackZone;
  bounds(name: Id): { lower: number; upper: number; lowerStrict: boolean; upperStrict: boolean };
  accepts(values: Record<Id, number>): boolean;
  /** Diagnostic only; the search does not select a witness. */
  witness(): Record<Id, number> | null;
}
export interface CompiledState {
  model: CompiledNetwork;
  state: SymbolicState;
  key: string;
  groups: Map<Id, Group>;
  vehicles: Map<Id, { group: Id; member: number; segments: Id[]; directions: Record<Id, Direction> }>;
  couplings: [VehicleEnd, VehicleEnd][];
  poweredGroups: Id[];
  tracks: Record<Id, Required<TrackOrder>>;
  locks: Record<Id, Id>;
  zone: SlackZone;
}
export interface CompiledNetwork {
  definition: Definition;
  signature: string;
  junctionById: Record<Id, Junction>;
  segmentById: Record<Id, Segment>;
  stockById: Record<Id, Vehicle>;
}
export interface LogicalTransition {
  state: CompiledState;
  action: LogicalAction;
  /** Local affine/contact metadata, not graphical keyframes. */
  relation?: object;
}
export interface SearchOptions {
  maxStates?: number;
  maxMs?: number;
  weight?: number;
  maxLegs?: number;
  onProgress?: (progress: { expanded: number; generated: number; distance: number; depth: number }) => void;
}
export interface SearchStatistics { expanded: number; generated: number; elapsedMs: number }
export type SearchResult = SearchStatistics & (
  | { status: 'solved'; actions: LogicalAction[]; final: CompiledState }
  | { status: 'limit'; reason: 'maxStates' | 'maxMs' }
  | { status: 'exhausted' }
);
export interface ReplayResult { states: CompiledState[]; state: CompiledState; solved?: boolean }
export interface LogicalProblem {
  model: CompiledNetwork;
  initial: SymbolicState;
  goal: Goal;
  initialState(): CompiledState;
  next(state: CompiledState, options?: SearchOptions): LogicalTransition[];
  apply(state: CompiledState, action: LogicalAction): CompiledState;
  solved(state: CompiledState): boolean;
  solve(options?: SearchOptions): SearchResult;
  replay(actions: LogicalAction[]): ReplayResult;
}
