/** Data contract for the geometry-free state-model prototype. */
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
  /** Integer or half integer. Variables denote existential slack, not poses. */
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
  | { type: 'onSegment'; vehicle: Id; segment: Id }
  | { type: 'orientation'; vehicle: Id; segment: Id; direction: Direction }
  | { type: 'coupled'; a: VehicleEnd; b: VehicleEnd }
  | { type: 'orderOnSegment'; segment: Id; direction?: Direction; order: Id[] }
  /** Listed from engine/nose to tail; direction is the departure heading. */
  | { type: 'formation'; segment: Id; direction: Direction; engine?: Id; order: Id[] }
  /** Can span several segments, e.g. an Inglenook departure train. */
  | { type: 'chain'; engine?: Id; order: Id[] };
